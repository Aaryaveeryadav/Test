import { NextResponse, type NextRequest } from 'next/server'
import { z } from 'zod'
import { getProfile } from '@/lib/auth'
import { getStudentContext, getSchoolSettings, getTopicOverrideMap } from '@/lib/data'
import { createAdminClient } from '@/lib/supabase/admin'
import { rateLimit } from '@/lib/ratelimit'
import { OllamaError } from '@/lib/ai/ollama'
import {
  explainTopic,
  generateQuizQuestions,
  gradeShortAnswer,
  LEVEL_ORDER,
  type LearnLevel
} from '@/lib/learning'

export const runtime = 'nodejs'
export const maxDuration = 120

const bodySchema = z.object({
  command: z.enum(['explain', 'quiz', 'submit']),
  kind: z.enum(['topic', 'chapter', 'subject', 'pop']).nullish(),
  topic_id: z.string().uuid().nullish(),
  subject_id: z.string().uuid().nullish(),
  chapter_id: z.string().uuid().nullish(),
  chat_id: z.string().uuid().nullish(),
  topic_ids: z.array(z.string().uuid()).max(40).nullish(),
  level: z.enum(['easy', 'medium', 'hard']).nullish(),
  different: z.boolean().nullish(),
  quiz_id: z.string().uuid().nullish(),
  answers: z.array(z.object({ question_id: z.string().uuid(), value: z.string().max(2000) })).max(40).nullish()
})

interface QuizQuestionRow {
  id: string
  position: number
  prompt: string
  options: string[] | null
  correct_index: number | null
  model_answer: string | null
  explanation: string | null
  topic_id: string | null
}

const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function POST(req: NextRequest) {
  const profile = await getProfile()
  if (!profile) return NextResponse.json({ error: 'Please sign in.' }, { status: 401 })
  if (profile.role !== 'student') {
    return NextResponse.json({ error: 'Only students can use the learning flow.' }, { status: 403 })
  }

  let body: z.infer<typeof bodySchema>
  try {
    body = bodySchema.parse(await req.json())
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  }

  // Fail closed: a limiter outage must not open an unlimited AI window.
  const { ok } = await rateLimit(`learning:${profile.id}`, 40, 3600, { failClosed: true })
  if (!ok) {
    return NextResponse.json({ error: 'You have used your fair-share of AI checks for this hour. Take a short break and try again.' }, { status: 429 })
  }

  const ctx = await getStudentContext(profile)
  if (!ctx) {
    return NextResponse.json({ error: 'No study context is set up for you yet.' }, { status: 403 })
  }
  const admin = createAdminClient()
  const settings = await getSchoolSettings(ctx.schoolId)
  const threshold = settings.mastery_threshold
  const defaultCount = Math.min(8, Math.max(2, settings.quiz_question_count))

  // --- helpers --------------------------------------------------------------

  /** Verify the topic belongs to an enabled subject and is not excluded. */
  const resolveTopic = async (topicId: string) => {
    if (!uuidRe.test(topicId)) return null
    const { data: topic } = await admin
      .from('topics')
      .select('id, title, description, status, chapter_id, chapters(id, number, title, subject_id, status)')
      .eq('id', topicId)
      .eq('status', 'active')
      .maybeSingle()
    if (!topic) return null
    const chapter = topic.chapters as unknown as { id: string; number: number; title: string; subject_id: string; status: string } | null
    if (!chapter || chapter.status !== 'active') return null
    if (!ctx.subjects.some((s) => s.id === chapter.subject_id)) return null
    const overrides = await getTopicOverrideMap(ctx.schoolClassId, chapter.subject_id)
    if (overrides.get(topic.id) === 'excluded') return null
    return {
      topic: { id: topic.id, title: topic.title, description: topic.description },
      chapter: { id: chapter.id, number: chapter.number, title: chapter.title },
      subjectId: chapter.subject_id,
      subjectName: ctx.subjects.find((s) => s.id === chapter.subject_id)!.name,
      overrides
    }
  }

  /** Non-excluded active topics for a subject (optionally one chapter). */
  const topicsFor = async (subjectId: string, chapterId: string | null) => {
    const { data: chapters } = await admin
      .from('chapters')
      .select('id, number, title, status, topics(id, title, status)')
      .eq('subject_id', subjectId)
      .eq('status', 'active')
      .order('number')
    const overrides = await getTopicOverrideMap(ctx.schoolClassId, subjectId)
    const out: { id: string; title: string; chapterId: string; chapterTitle: string }[] = []
    for (const c of chapters ?? []) {
      if (chapterId && c.id !== chapterId) continue
      for (const t of (c.topics ?? []) as { id: string; title: string; status: string }[]) {
        if (t.status !== 'active' || overrides.get(t.id) === 'excluded') continue
        out.push({ id: t.id, title: t.title, chapterId: c.id, chapterTitle: c.title })
      }
    }
    return out
  }

  /** Chapter test gate: every non-excluded topic must be mastered. */
  const chapterUnlocked = async (subjectId: string, chapterId: string) => {
    const topics = await topicsFor(subjectId, chapterId)
    if (topics.length === 0) return { ok: false as const, reason: 'This chapter has no topics yet.', topics }
    const { data: progress } = await admin
      .from('topic_progress')
      .select('topic_id, status')
      .eq('student_id', profile.id)
      .in('topic_id', topics.map((t) => t.id))
    const mastered = new Set((progress ?? []).filter((p) => p.status === 'mastered').map((p) => p.topic_id))
    const remaining = topics.filter((t) => !mastered.has(t.id))
    if (remaining.length > 0) {
      return {
        ok: false as const,
        reason: `Finish learning the chapter first — ${remaining.length} topic${remaining.length === 1 ? '' : 's'} still to master (starting with “${remaining[0].title}”).`,
        topics
      }
    }
    return { ok: true as const, reason: null, topics }
  }

  const excludedIdsFor = async (subjectId: string) => {
    const overrides = await getTopicOverrideMap(ctx.schoolClassId, subjectId)
    return [...overrides.entries()].filter(([, v]) => v === 'excluded').map(([k]) => k)
  }

  try {
    // -----------------------------------------------------------------------
    // EXPLAIN a topic at a level (optionally from a different angle)
    // -----------------------------------------------------------------------
    if (body.command === 'explain') {
      if (!body.topic_id) return NextResponse.json({ error: 'Missing topic.' }, { status: 400 })
      const resolved = await resolveTopic(body.topic_id)
      if (!resolved) return NextResponse.json({ error: 'That topic is not available for you.' }, { status: 403 })
      const level: LearnLevel = body.level && LEVEL_ORDER.includes(body.level) ? body.level : 'easy'
      const { markdown, offline } = await explainTopic({
        boardName: ctx.boardName,
        grade: ctx.grade,
        subjectName: resolved.subjectName,
        chapterTitle: resolved.chapter.title,
        chapterNumber: resolved.chapter.number,
        topicTitle: resolved.topic.title,
        topicDescription: resolved.topic.description,
        level,
        differentAngle: Boolean(body.different),
        subjectId: resolved.subjectId,
        chapterId: resolved.chapter.id,
        excludeTopicIds: await excludedIdsFor(resolved.subjectId),
        schoolId: ctx.schoolId
      })
      return NextResponse.json({ markdown, offline, level })
    }

    // -----------------------------------------------------------------------
    // QUIZ: topic level-check / chapter test / subject test / tutor pop quiz
    // -----------------------------------------------------------------------
    if (body.command === 'quiz') {
      const kind = body.kind ?? 'topic'
      let subjectId = ctx.subjects[0]?.id
      let chapterId: string | null = null
      let level: LearnLevel | null = null
      let quizTopicId: string | null = null
      let topicPool: { id: string; title: string }[] = []
      let sourceQuestion: string | null = null
      let sourceAnswer: string | null = null

      if (kind === 'topic') {
        if (!body.topic_id) return NextResponse.json({ error: 'Missing topic.' }, { status: 400 })
        const resolved = await resolveTopic(body.topic_id)
        if (!resolved) return NextResponse.json({ error: 'That topic is not available for you.' }, { status: 403 })
        level = body.level && LEVEL_ORDER.includes(body.level) ? body.level : 'easy'
        quizTopicId = resolved.topic.id
        subjectId = resolved.subjectId
        chapterId = resolved.chapter.id
        topicPool = [resolved.topic]
      } else if (kind === 'chapter') {
        if (!body.chapter_id) return NextResponse.json({ error: 'Missing chapter.' }, { status: 400 })
        const { data: chapter } = await admin
          .from('chapters')
          .select('id, title, subject_id, status')
          .eq('id', body.chapter_id)
          .maybeSingle()
        if (!chapter || chapter.status !== 'active' || !ctx.subjects.some((s) => s.id === chapter.subject_id)) {
          return NextResponse.json({ error: 'That chapter is not available for you.' }, { status: 403 })
        }
        subjectId = chapter.subject_id
        chapterId = chapter.id
        const gate = await chapterUnlocked(subjectId, chapter.id)
        if (!gate.ok) return NextResponse.json({ error: gate.reason }, { status: 403 })
        topicPool = gate.topics.map((t) => ({ id: t.id, title: t.title }))
      } else if (kind === 'subject') {
        if (!body.subject_id || !ctx.subjects.some((s) => s.id === body.subject_id)) {
          return NextResponse.json({ error: 'That subject is not enabled for you.' }, { status: 403 })
        }
        subjectId = body.subject_id
        // topic_ids are real topic ids; keep only ones that belong to the subject.
        const all = await topicsFor(subjectId, null)
        const wanted = (body.topic_ids ?? []).filter((id) => all.some((t) => t.id === id))
        topicPool = (wanted.length > 0 ? all.filter((t) => wanted.includes(t.id)) : all).map((t) => ({ id: t.id, title: t.title }))
        if (topicPool.length === 0) return NextResponse.json({ error: 'No topics available for this test.' }, { status: 400 })
      } else if (kind === 'pop') {
        if (!body.chat_id) return NextResponse.json({ error: 'Missing chat.' }, { status: 400 })
        const { data: chat } = await admin
          .from('chats')
          .select('id, subject_id, chapter_id, student_id')
          .eq('id', body.chat_id)
          .eq('student_id', profile.id)
          .maybeSingle()
        if (!chat) return NextResponse.json({ error: 'Chat not found.' }, { status: 404 })
        subjectId = chat.subject_id
        chapterId = chat.chapter_id
        const scopeTopics = await topicsFor(subjectId, chat.chapter_id)
        topicPool = scopeTopics.map((t) => ({ id: t.id, title: t.title }))
        const { data: recent } = await admin
          .from('messages')
          .select('role, content')
          .eq('chat_id', chat.id)
          .order('created_at', { ascending: false })
          .limit(4)
        const lastUser = (recent ?? []).find((m) => m.role === 'user')
        const lastAssistant = (recent ?? []).find((m) => m.role === 'assistant')
        sourceQuestion = lastUser?.content.slice(0, 400) ?? null
        sourceAnswer = lastAssistant?.content.slice(0, 1600) ?? null
        if (!sourceAnswer) return NextResponse.json({ error: 'There is no tutor answer in this chat yet.' }, { status: 400 })
      }

      if (!subjectId) return NextResponse.json({ error: 'No subject available.' }, { status: 400 })
      const excludeTopicIds = await excludedIdsFor(subjectId)

      const { questions, offline } = await generateQuizQuestions({
        count: kind === 'topic' ? defaultCount : Math.min(10, defaultCount * 2),
        boardName: ctx.boardName,
        grade: ctx.grade,
        subjectName: ctx.subjects.find((s) => s.id === subjectId)?.name ?? '',
        chapterTitle: null,
        topicTitles: topicPool.map((t) => t.title).slice(0, 25),
        level: level ?? undefined,
        kind,
        sourceQuestion,
        sourceAnswer,
        subjectId,
        chapterId,
        excludeTopicIds,
        schoolId: ctx.schoolId
      })
      // chapter title for records
      let chapterTitle: string | null = null
      if (chapterId) {
        const { data: ch } = await admin.from('chapters').select('title, number').eq('id', chapterId).maybeSingle()
        chapterTitle = ch ? `${ch.number}. ${ch.title}` : null
      }

      const { data: quiz, error: quizErr } = await admin
        .from('quizzes')
        .insert({
          student_id: profile.id,
          kind,
          subject_id: subjectId,
          chapter_id: chapterId,
          topic_id: quizTopicId,
          level,
          status: 'active',
          source_question: sourceQuestion?.slice(0, 400) ?? null
        })
        .select('id')
        .single()
      if (quizErr || !quiz) return NextResponse.json({ error: 'Could not start the quiz. Please try again.' }, { status: 500 })

      const topicIdByTitle = new Map(topicPool.map((t) => [t.title.toLowerCase(), t.id]))
      const rows = questions.map((q, i) => ({
        quiz_id: quiz.id,
        position: i + 1,
        prompt: q.prompt,
        options: q.options,
        correct_index: q.correct_index,
        model_answer: q.model_answer,
        explanation: q.explanation,
        topic_id: q.topicTitle ? topicIdByTitle.get(q.topicTitle.toLowerCase()) ?? null : null
      }))
      const { data: qRows, error: qErr } = await admin.from('quiz_questions').insert(rows).select('id, position, prompt, options')
      if (qErr || !qRows) return NextResponse.json({ error: 'Could not save the quiz. Please try again.' }, { status: 500 })

      return NextResponse.json({
        quiz_id: quiz.id,
        kind,
        level,
        offline,
        chapter_title: chapterTitle,
        threshold,
        questions: (qRows as { id: string; position: number; prompt: string; options: string[] | null }[])
          .sort((a, b) => a.position - b.position)
          .map((q) => ({ id: q.id, prompt: q.prompt, options: q.options }))
      })
    }

    // -----------------------------------------------------------------------
    // SUBMIT: grade a quiz, record attempts, update the mastery ladder
    // -----------------------------------------------------------------------
    if (body.command === 'submit') {
      if (!body.quiz_id || !body.answers) return NextResponse.json({ error: 'Missing quiz or answers.' }, { status: 400 })
      const { data: quiz } = await admin
        .from('quizzes')
        .select('id, kind, subject_id, chapter_id, topic_id, level, status')
        .eq('id', body.quiz_id)
        .eq('student_id', profile.id)
        .maybeSingle()
      if (!quiz) return NextResponse.json({ error: 'Quiz not found.' }, { status: 404 })
      if (quiz.status !== 'active') return NextResponse.json({ error: 'This quiz was already submitted.' }, { status: 400 })

      const { data: qRows } = await admin
        .from('quiz_questions')
        .select('id, position, prompt, options, correct_index, model_answer, explanation, topic_id')
        .eq('quiz_id', quiz.id)
        .order('position')
      const questions = (qRows ?? []) as QuizQuestionRow[]
      if (questions.length === 0) return NextResponse.json({ error: 'Quiz has no questions.' }, { status: 400 })

      const answerByQuestion = new Map(body.answers.map((a) => [a.question_id, a.value]))
      let score = 0
      const results = []
      const mistakeRows: Record<string, unknown>[] = []
      const attemptRows: {
        student_id: string
        subject_id: string
        chapter_id: string | null
        topic_id: string | null
        source: string
        question_ref: string
        correct: boolean
      }[] = []

      for (const q of questions) {
        const value = answerByQuestion.get(q.id)?.trim() ?? ''
        let correct = false
        if (q.options && q.correct_index !== null) {
          const idx = Number(value)
          correct = Number.isInteger(idx) && idx === q.correct_index
        } else {
          correct = gradeShortAnswer(q.model_answer ?? '', value)
        }
        if (correct) score += 1
        if (!correct) {
          // Mistake Notebook: one row per (student, question); a repeat miss
          // refreshes the entry and reopens it for review.
          mistakeRows.push({
            student_id: profile.id,
            subject_id: quiz.subject_id,
            chapter_id: quiz.chapter_id,
            topic_id: q.topic_id,
            quiz_id: quiz.id,
            question_id: q.id,
            prompt: q.prompt.slice(0, 600),
            expected: (q.options && q.correct_index !== null ? q.options[q.correct_index] : q.model_answer ?? '')?.slice(0, 400) ?? null,
            given: value.slice(0, 400) || null,
            explanation: (q.explanation ?? '').slice(0, 600) || null,
            source: quiz.kind === 'pop' ? 'pop' : 'quiz',
            resolved: false
          })
        }
        results.push({
          question_id: q.id,
          prompt: q.prompt,
          given: value,
          correct,
          expected: q.options && q.correct_index !== null ? q.options[q.correct_index] : q.model_answer ?? '',
          explanation: q.explanation ?? ''
        })
        attemptRows.push({
          student_id: profile.id,
          subject_id: quiz.subject_id,
          chapter_id: quiz.chapter_id,
          topic_id: q.topic_id,
          source: 'self',
          question_ref: `quiz:${quiz.id}`,
          correct
        })
        await admin.from('quiz_answers').insert({
          quiz_id: quiz.id,
          question_id: q.id,
          answer_text: value.slice(0, 2000),
          correct
        })
      }
      if (attemptRows.length > 0) await admin.from('practice_attempts').insert(attemptRows)
      if (mistakeRows.length > 0) {
        await admin.from('mistake_notebook').upsert(mistakeRows, { onConflict: 'student_id,question_id' })
      }

      await admin
        .from('quizzes')
        .update({ status: 'completed', score, max_score: questions.length, completed_at: new Date().toISOString() })
        .eq('id', quiz.id)

      const maxScore = questions.length
      const pct = Math.round((score / maxScore) * 100)
      let progress: { level: string; status: string; next_step: string } | null = null

      if (quiz.kind === 'topic' && quiz.topic_id) {
        const level: LearnLevel = (['easy', 'medium', 'hard'] as LearnLevel[]).includes(quiz.level as LearnLevel)
          ? (quiz.level as LearnLevel)
          : 'easy'
        const passed = pct >= threshold
        let nextLevel: string = level
        let status: string = 'learning'
        let nextStep: string = 'retry'
        if (passed) {
          if (level === 'easy') {
            nextLevel = 'medium'
            nextStep = 'level_up'
          } else if (level === 'medium') {
            nextLevel = 'hard'
            nextStep = 'level_up'
          } else {
            nextLevel = 'mastered'
            status = 'mastered'
            nextStep = 'mastered'
          }
        } else {
          status = 'needs_review'
          nextStep = 'retry'
        }
        const { data: existing } = await admin
          .from('topic_progress')
          .select('id, quiz_attempts, status')
          .eq('student_id', profile.id)
          .eq('topic_id', quiz.topic_id)
          .maybeSingle()
        const prevStatus = existing?.status ?? null
        if (existing) {
          await admin
            .from('topic_progress')
            .update({
              level: nextLevel,
              status,
              last_score: pct,
              quiz_attempts: (existing.quiz_attempts ?? 0) + 1,
              updated_at: new Date().toISOString(),
              academic_year: ctx.academicYear
            })
            .eq('id', existing.id)
        } else {
          await admin.from('topic_progress').insert({
            student_id: profile.id,
            topic_id: quiz.topic_id,
            subject_id: quiz.subject_id,
            chapter_id: quiz.chapter_id,
            academic_year: ctx.academicYear,
            level: nextLevel,
            status,
            last_score: pct,
            quiz_attempts: 1
          })
        }
        progress = { level: nextLevel, status, next_step: nextStep }

        // Exam prep hook: fold the fresh quiz evidence into any active exam
        // plan for this subject (low score → re-prioritised). Best-effort and
        // scoped to the signed-in student's own plans.
        if (quiz.subject_id) {
          const { afterExamPlanQuizSubmit } = await import('@/actions/exam-actions')
          await afterExamPlanQuizSubmit(profile.id, quiz.subject_id)
        }

        // Persist clearly-defined learning events (badge inputs are real
        // records, not heuristics):
        //   comeback           — a topic that was needs_review is mastered again
        //   revision_completed — a mastered topic re-passes a check (spaced review)
        // One event per (student, kind, topic, UTC day) via the unique index;
        // duplicate passes on the same day are ignored, not re-counted.
        if (status === 'mastered' && quiz.topic_id && (prevStatus === 'needs_review' || prevStatus === 'mastered')) {
          const kind = prevStatus === 'needs_review' ? 'comeback' : 'revision_completed'
          await admin
            .from('learning_events')
            .upsert(
              {
                student_id: profile.id,
                kind,
                topic_id: quiz.topic_id,
                subject_id: quiz.subject_id,
                event_day: new Date().toISOString().slice(0, 10)
              },
              { onConflict: 'student_id,kind,topic_id,event_day', ignoreDuplicates: true }
            )
        }
      }

      return NextResponse.json({ score, max_score: maxScore, pct, threshold, results, progress })
    }

    return NextResponse.json({ error: 'Unknown command.' }, { status: 400 })
  } catch (err) {
    if (err instanceof OllamaError) {
      return NextResponse.json({ error: err.message, model_online: false }, { status: 503 })
    }
    console.error('learning_command_failed', err)
    return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 })
  }
}
