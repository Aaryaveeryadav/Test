'use server'

import { revalidatePath } from 'next/cache'
import { requireRole } from '@/lib/auth'
import { getStudentContext, getSchoolSettings, getSubjectChapters, getTopicOverrideMap } from '@/lib/data'
import { createAdminClient } from '@/lib/supabase/admin'
import { bool, optStr, str } from '@/lib/form'
import { gradeShortAnswer, generateQuizQuestions } from '@/lib/learning'
import {
  buildTopicBreakdown,
  selectPaperQuestions,
  type PaperCandidate,
  type PaperSourceType
} from '@/lib/paper'
import { afterExamPlanQuizSubmit } from '@/actions/exam-actions'
import { stripDemoSuffix } from '@/lib/utils'
import type { ActionState } from '@/lib/types'

/**
 * Practice-paper builder actions. Every paper belongs to one signed-in student
 * (ownership re-checked in code, RLS as defence in depth). Questions come from
 * the student's OWN scope: subjects enabled for their class section, chapters
 * of that subject, teacher topics not excluded. Nothing is invented to fill a
 * paper — if no suitable approved questions exist, the builder says so.
 */

const ALLOWED_COUNTS = [10, 15, 20, 25, 30, 40, 50]
const ALLOWED_DURATIONS = [15, 30, 45, 60, 90, 120]
const ALLOWED_DIFFICULTY = ['mixed', 'easy', 'medium', 'hard']
const ALLOWED_TAGS = ['important', 'revisit', 'exam']

export async function createPaper(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireRole('student')
  const subjectId = str(formData, 'subject_id')
  const chapterIds = formData.getAll('chapter_ids').map((c) => String(c)).filter(Boolean)
  const count = Number(str(formData, 'count') || '20')
  const duration = Number(str(formData, 'duration') || '30')
  const difficulty = str(formData, 'difficulty') || 'mixed'
  const includeAi = bool(formData, 'include_ai')

  if (!ALLOWED_COUNTS.includes(count)) return { error: 'Pick a paper length between 10 and 50 questions.' }
  if (!ALLOWED_DURATIONS.includes(duration)) return { error: 'Pick a duration of 15, 30, 45, 60, 90 or 120 minutes.' }
  if (!ALLOWED_DIFFICULTY.includes(difficulty)) return { error: 'Unknown difficulty.' }

  const ctx = await getStudentContext(profile)
  const subject = ctx?.subjects.find((s) => s.id === subjectId)
  if (!ctx || !subject) return { error: 'That subject is not enabled for your class section.' }

  const chapters = await getSubjectChapters(subjectId)
  const selectedChapters = chapters.filter((c) => chapterIds.includes(c.id))
  if (chapterIds.length === 0 || selectedChapters.length !== chapterIds.length) {
    return { error: 'Choose at least one chapter of this subject.' }
  }
  const overrides = await getTopicOverrideMap(ctx.schoolClassId, subjectId)
  const excludedTopicIds = selectedChapters.flatMap((c) => c.topics.filter((t) => overrides.get(t.id) === 'excluded').map((t) => t.id))

  const admin = createAdminClient()
  const chapterFilter = selectedChapters.map((c) => c.id)

  // ---- Approved pools (teacher practice questions first, then board PYQs) ----
  const [{ data: notes }, { data: pyqRows }] = await Promise.all([
    admin
      .from('school_notes')
      .select('id, title, body, chapter_id, topic_id, chapters(number)')
      .eq('school_id', ctx.schoolId)
      .eq('subject_id', subjectId)
      .eq('kind', 'practice_question')
      .eq('status', 'published')
      .order('created_at', { ascending: false })
      .limit(150),
    admin
      .from('pyqs')
      .select('id, year, exam, question_no, question_text, answer_text, marks, chapter_id, chapters(number)')
      .eq('subject_id', subjectId)
      .eq('status', 'active')
      .order('year', { ascending: false })
      .limit(300)
  ])

  const candidates: PaperCandidate[] = []
  for (const n of notes ?? []) {
    if (!n.chapter_id || !chapterFilter.includes(n.chapter_id)) continue
    if (n.topic_id && excludedTopicIds.includes(n.topic_id)) continue // teacher excluded this topic
    const chNumber = (n.chapters as unknown as { number: number } | null)?.number ?? 99
    candidates.push({
      sourceType: 'teacher_question',
      sourceId: n.id,
      topicId: n.topic_id ?? null,
      chapterId: n.chapter_id,
      prompt: n.body.slice(0, 600),
      options: null,
      correctIndex: null,
      keyText: null, // teacher questions carry no structured key — self-checked, never auto-graded
      keyStatus: 'none',
      explanation: null,
      marks: null,
      chapterNumber: chNumber,
      provenance: n.title.slice(0, 80)
    })
  }
  for (const q of pyqRows ?? []) {
    if (!q.chapter_id || !chapterFilter.includes(q.chapter_id)) continue
    const chNumber = (q.chapters as unknown as { number: number } | null)?.number ?? 99
    candidates.push({
      sourceType: 'pyq',
      sourceId: q.id,
      topicId: null, // PYQs are chapter-scoped in Sahayak
      chapterId: q.chapter_id,
      prompt: stripDemoSuffix(q.question_text).slice(0, 600),
      options: null,
      correctIndex: null,
      keyText: q.answer_text ? q.answer_text.slice(0, 500) : null, // key printed in the uploaded paper — unverified
      keyStatus: q.answer_text ? 'source_paper' : 'none',
      explanation: null,
      marks: q.marks ?? null,
      chapterNumber: chNumber,
      provenance: `${q.year}${q.exam ? ` ${q.exam}` : ''}${q.question_no ? ` · Q${q.question_no}` : ''}`
    })
  }

  // ---- AI fill (local model, grounded in approved material, clearly labelled)
  let aiCandidates: PaperCandidate[] = []
  const approvedAvailable = candidates.length
  // Online model fill is bounded (latency budget); the offline builder has no
  // such cap — approved material fills whatever the model could not.
  const aiSlots = includeAi ? Math.min(30, Math.max(0, count - approvedAvailable)) : 0
  if (aiSlots > 0) {
    const topicTitles = selectedChapters
      .flatMap((c) => c.topics.map((t) => t.title))
      .filter((t) => !excludedTopicIds.includes(t))
      .slice(0, 12)
    try {
      const gen = await generateQuizQuestions({
        count: aiSlots,
        boardName: ctx.boardName,
        grade: ctx.grade,
        subjectName: subject.name,
        chapterTitle: selectedChapters.length === 1 ? selectedChapters[0].title : null,
        topicTitles,
        level: difficulty === 'mixed' ? undefined : (difficulty as 'easy' | 'medium' | 'hard'),
        kind: 'chapter',
        subjectId,
        chapterId: selectedChapters.length === 1 ? selectedChapters[0].id : null,
        excludeTopicIds: excludedTopicIds,
        schoolId: ctx.schoolId
      })
      aiCandidates = gen.questions.map((q, i) => {
        const matchedTopic = q.topicTitle
          ? selectedChapters.flatMap((c) => c.topics).find((t) => t.title === q.topicTitle && overrides.get(t.id) !== 'excluded')
          : null
        return {
          sourceType: 'ai' as PaperSourceType,
          sourceId: `generated-${i}`,
          topicId: matchedTopic?.id ?? null,
          chapterId: matchedTopic ? selectedChapters.find((c) => c.topics.some((t) => t.id === matchedTopic.id))?.id ?? null : null,
          prompt: q.prompt,
          options: q.options,
          correctIndex: q.correct_index,
          keyText: q.model_answer || null,
          keyStatus: 'ai_generated' as const,
          explanation: q.explanation || null,
          marks: q.marks ?? null,
          chapterNumber: 99, // AI fill always sorts after approved questions
          provenance: gen.offline ? 'built offline from your approved material' : null
        }
      })
    } catch (err) {
      // Model unavailable — the paper is still built from approved questions; never invented.
      if (approvedAvailable === 0) {
        return {
          error:
            'No approved questions are available for these chapters and the local model could not be reached to generate labelled practice questions. Try again when the model server is running.'
        }
      }
      console.error('paper_ai_fill_skipped', (err as Error).message)
    }
  }

  const { questions, aiUsed } = selectPaperQuestions([...candidates, ...aiCandidates], { targetCount: count, aiSlots })
  if (questions.length === 0) {
    return { error: 'No suitable questions are available for the chapters you picked — nothing was invented. Upload PYQs or ask your teacher for practice questions.' }
  }

  const totalMarks = questions.reduce((sum, q) => sum + q.marks, 0)
  const { data: paper, error } = await admin
    .from('practice_papers')
    .insert({
      student_id: profile.id,
      subject_id: subjectId,
      title: `${subject.name} practice paper · ${new Date().toISOString().slice(0, 10)}`,
      chapter_ids: chapterFilter,
      duration_minutes: duration,
      total_marks: totalMarks,
      difficulty,
      include_ai: includeAi,
      ai_question_count: aiUsed
    })
    .select('id')
    .single()
  if (error || !paper) return { error: 'Could not create the paper. Please try again.' }

  await admin.from('practice_paper_questions').insert(
    questions.map((q, i) => ({
      paper_id: paper.id,
      position: i + 1,
      source_type: q.sourceType,
      source_id: q.sourceId.startsWith('generated-') ? null : q.sourceId,
      topic_id: q.topicId,
      chapter_id: q.chapterId,
      prompt: q.prompt,
      options: q.options,
      correct_index: q.correctIndex,
      model_answer: q.modelAnswer,
      explanation: q.explanation,
      marks: q.marks,
      answer_key_status: q.answerKeyStatus,
      auto_gradable: q.autoGradable
    }))
  )

  revalidatePath('/student/paper')
  revalidatePath('/student/today')
  return { success: `Paper ready — ${questions.length} questions, ${totalMarks} marks (suggested), ${duration} min. Good luck!` }
}

export async function submitPaper(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireRole('student')
  const paperId = str(formData, 'paper_id')
  if (!paperId) return { error: 'Missing paper.' }

  const admin = createAdminClient()
  const { data: paper } = await admin
    .from('practice_papers')
    .select('id, student_id, subject_id, status, duration_minutes')
    .eq('id', paperId)
    .maybeSingle()
  if (!paper || paper.student_id !== profile.id) return { error: 'Paper not found.' }
  if (paper.status !== 'active') return { error: 'This paper was already submitted.' }

  const ctx = await getStudentContext(profile)
  if (!ctx || !ctx.subjects.some((s) => s.id === paper.subject_id)) return { error: 'This subject is not enabled for you.' }

  const { data: questions } = await admin
    .from('practice_paper_questions')
    .select('id, position, topic_id, chapter_id, prompt, options, correct_index, model_answer, marks, auto_gradable, explanation')
    .eq('paper_id', paperId)
    .order('position')
  if (!questions || questions.length === 0) return { error: 'This paper has no questions.' }

  const topicTitles = new Map<string, string>()
  if (questions.some((q) => q.topic_id)) {
    const { data: tRows } = await admin
      .from('topics')
      .select('id, title')
      .in('id', questions.filter((q) => q.topic_id).map((q) => q.topic_id as string))
    for (const t of tRows ?? []) topicTitles.set(t.id, t.title)
  }

  let score = 0
  let gradedMarks = 0
  const attempts: { student_id: string; subject_id: string; chapter_id: string | null; topic_id: string | null; source: string; question_ref: string; correct: boolean }[] = []
  const breakdownRows: { topicId: string | null; topicTitle: string | null; correct: boolean | null; marks: number; awarded: number | null }[] = []
  const mistakeInserts: Record<string, unknown>[] = []
  const mistakeRefs = questions.map((q) => `paper:${q.id}`)

  for (const q of questions) {
    const raw = str(formData, `q_${q.id}`)
    let correct: boolean | null = null
    let awarded: number | null = null
    let given: string | null = null

    if (q.auto_gradable && Array.isArray(q.options) && q.correct_index != null) {
      gradedMarks += q.marks
      const selected = raw === '' ? null : Number(raw)
      given = selected != null && q.options && q.options[selected] != null ? String(q.options[selected]) : null
      correct = selected != null && selected === q.correct_index
      awarded = correct ? q.marks : 0
    } else if (q.auto_gradable && q.model_answer) {
      gradedMarks += q.marks
      given = raw || null
      correct = raw.trim().length > 0 ? gradeShortAnswer(q.model_answer, raw) : false
      awarded = correct ? q.marks : 0
    } else {
      given = raw || null // self-check — withheld from automatic grading by design
    }

    if (typeof awarded === 'number') score += awarded
    breakdownRows.push({ topicId: q.topic_id, topicTitle: q.topic_id ? topicTitles.get(q.topic_id) ?? null : null, correct, marks: q.marks, awarded })

    if (correct !== null && q.topic_id) {
      attempts.push({
        student_id: profile.id,
        subject_id: paper.subject_id,
        chapter_id: q.chapter_id,
        topic_id: q.topic_id,
        source: 'paper',
        question_ref: `paper:${q.id}`,
        correct
      })
    }

    if (correct === false) {
      mistakeInserts.push({
        student_id: profile.id,
        subject_id: paper.subject_id,
        chapter_id: q.chapter_id,
        topic_id: q.topic_id,
        prompt: q.prompt.slice(0, 500),
        expected: q.model_answer ? q.model_answer.slice(0, 500) : null,
        given: given ? given.slice(0, 500) : null,
        explanation: q.explanation ? q.explanation.slice(0, 500) : null,
        source: 'practice',
        practice_ref: `paper:${q.id}`
      })
    }
  }

  // Record attempts in the SAME pipeline as everything else (progress stays canonical).
  if (attempts.length > 0) await admin.from('practice_attempts').insert(attempts)

  // Missed checked questions land in the existing mistake notebook (deduped;
  // re-missing a conquered question reopens it).
  if (mistakeInserts.length > 0) {
    const { data: existing } = await admin
      .from('mistake_notebook')
      .select('id, practice_ref, resolved')
      .eq('student_id', profile.id)
      .in('practice_ref', mistakeRefs.filter(Boolean))
    const existingMap = new Map((existing ?? []).map((m) => [m.practice_ref, m]))
    const toInsert: Record<string, unknown>[] = []
    const toReopen: string[] = []
    for (const m of mistakeInserts) {
      const prev = existingMap.get(m.practice_ref as string)
      if (!prev) toInsert.push(m)
      else if (prev.resolved) toReopen.push(prev.id)
    }
    if (toInsert.length > 0) {
      const { error: mErr } = await admin.from('mistake_notebook').insert(toInsert)
      if (mErr && mErr.code !== '23505') console.error('paper_mistake_insert_failed', mErr.message)
    }
    for (const id of toReopen) {
      await admin
        .from('mistake_notebook')
        .update({ resolved: false, resolved_at: null, updated_at: new Date().toISOString() })
        .eq('id', id)
        .eq('student_id', profile.id)
    }
  }

  const breakdown = buildTopicBreakdown(breakdownRows)
  const { error: updErr } = await admin
    .from('practice_papers')
    .update({
      status: 'completed',
      score,
      max_score: gradedMarks,
      topic_breakdown: breakdown,
      completed_at: new Date().toISOString()
    })
    .eq('id', paperId)
    .eq('student_id', profile.id)
  if (updErr) return { error: 'Could not save your paper result. Please try again.' }

  // Fold the fresh evidence into any active exam-prep plan for this subject.
  await afterExamPlanQuizSubmit(profile.id, paper.subject_id)

  revalidatePath('/student/paper')
  revalidatePath('/student/mistakes')
  revalidatePath('/student/progress')
  revalidatePath('/student/today')
  const selfChecked = breakdownRows.filter((r) => r.correct === null).length
  return {
    success:
      `Paper submitted — ${score}/${gradedMarks} on auto-checked questions` +
      (selfChecked > 0 ? ` (${selfChecked} self-checked question${selfChecked === 1 ? '' : 's'} were not auto-graded)` : '') +
      '. Wrong answers were added to your mistake notebook.'
  }
}

export async function flagQuestion(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireRole('student')
  const sourceType = str(formData, 'source_type') as 'pyq' | 'teacher_question' | 'paper_question' | 'quiz_question'
  const sourceId = str(formData, 'source_id')
  const subjectId = str(formData, 'subject_id')
  const questionText = str(formData, 'question_text')
  const note = optStr(formData, 'flag_note') ?? ''
  if (!sourceId || !questionText) return { error: 'Missing question.' }
  if (!['pyq', 'teacher_question', 'paper_question', 'quiz_question'].includes(sourceType)) return { error: 'Unknown question source.' }

  const ctx = await getStudentContext(profile)
  if (!ctx || (subjectId && !ctx.subjects.some((s) => s.id === subjectId))) return { error: 'This subject is not enabled for you.' }

  const admin = createAdminClient()
  const { data: existing } = await admin
    .from('question_flags')
    .select('id, status')
    .eq('student_id', profile.id)
    .eq('source_type', sourceType)
    .eq('source_id', sourceId)
    .maybeSingle()
  if (existing?.status === 'open') return { success: 'You already flagged this question — your teacher will see it shortly.' }

  const { error } = await admin.from('question_flags').insert({
    student_id: profile.id,
    school_id: ctx.schoolId,
    subject_id: subjectId || null,
    source_type: sourceType,
    source_id: sourceId,
    question_text: questionText.slice(0, 500),
    note: note ? note.slice(0, 500) : null
  })
  if (error) return { error: 'Could not send the flag. Please try again.' }
  return { success: 'Flagged for teacher review — thank you for helping keep questions accurate.' }
}

export async function toggleSavedQuestion(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireRole('student')
  const sourceType = str(formData, 'source_type') as 'pyq' | 'teacher_question' | 'paper_question'
  const sourceId = str(formData, 'source_id')
  const subjectId = str(formData, 'subject_id')
  const remove = str(formData, 'remove') === '1'
  if (!sourceId) return { error: 'Missing question.' }
  if (!['pyq', 'teacher_question', 'paper_question'].includes(sourceType)) return { error: 'Unknown question source.' }

  const ctx = await getStudentContext(profile)
  if (!ctx || (subjectId && !ctx.subjects.some((s) => s.id === subjectId))) return { error: 'This subject is not enabled for you.' }

  const admin = createAdminClient()
  if (remove) {
    await admin.from('saved_questions').delete().eq('student_id', profile.id).eq('source_type', sourceType).eq('source_id', sourceId)
    revalidatePath('/student/saved')
    return { success: 'Removed from your saved questions.' }
  }

  const questionText = str(formData, 'question_text')
  if (!questionText) return { error: 'Missing question text.' }
  const { data: existing } = await admin
    .from('saved_questions')
    .select('id')
    .eq('student_id', profile.id)
    .eq('source_type', sourceType)
    .eq('source_id', sourceId)
    .maybeSingle()
  if (existing) return { success: 'Already in your saved questions.' }

  const { error } = await admin.from('saved_questions').insert({
    student_id: profile.id,
    subject_id: subjectId,
    chapter_id: optStr(formData, 'chapter_id') || null,
    topic_id: optStr(formData, 'topic_id') || null,
    source_type: sourceType,
    source_id: sourceId,
    practice_ref: optStr(formData, 'practice_ref') || null,
    question_text: questionText.slice(0, 800),
    answer_text: optStr(formData, 'answer_text') ? (optStr(formData, 'answer_text') as string).slice(0, 800) : null
  })
  if (error) return { error: 'Could not save the question. Please try again.' }
  revalidatePath('/student/saved')
  return { success: 'Saved — find it under Saved questions with tags like Important or Exam.' }
}

export async function setSavedQuestionTags(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireRole('student')
  const savedId = str(formData, 'saved_id')
  const tags = formData
    .getAll('tags')
    .map((t) => String(t))
    .filter((t) => ALLOWED_TAGS.includes(t))
  const note = optStr(formData, 'note') ?? ''
  if (!savedId) return { error: 'Missing saved question.' }

  const admin = createAdminClient()
  const { data: row } = await admin.from('saved_questions').select('id').eq('id', savedId).eq('student_id', profile.id).maybeSingle()
  if (!row) return { error: 'Saved question not found.' }
  const { error } = await admin
    .from('saved_questions')
    .update({ tags, note: note ? note.slice(0, 300) : null, updated_at: new Date().toISOString() })
    .eq('id', savedId)
    .eq('student_id', profile.id)
  if (error) return { error: 'Could not update the tags.' }
  revalidatePath('/student/saved')
  return {}
}
