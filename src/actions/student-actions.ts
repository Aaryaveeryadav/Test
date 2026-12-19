'use server'

import { revalidatePath } from 'next/cache'
import { requireRole } from '@/lib/auth'
import { getStudentContext, getTopicOverrideMap } from '@/lib/data'
import { createAdminClient } from '@/lib/supabase/admin'
import { gradeShortAnswer } from '@/lib/learning'
import { bool, num, optStr, str } from '@/lib/form'
import type { ActionState } from '@/lib/types'

/** Student flags an AI answer for teacher review. */
export async function flagMessage(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireRole('student')
  const messageId = str(formData, 'message_id')
  const note = optStr(formData, 'flag_note') ?? ''
  if (!messageId) return { error: 'Missing message.' }

  const admin = createAdminClient()
  const { data: msg } = await admin
    .from('messages')
    .select('id, chat_id, chats(student_id)')
    .eq('id', messageId)
    .maybeSingle()
  const chatStudent = (msg?.chats as unknown as { student_id: string } | null)?.student_id
  if (!msg || chatStudent !== profile.id) return { error: 'Message not found.' }

  await admin
    .from('messages')
    .update({ flag_status: 'flagged', flag_note: note || null })
    .eq('id', messageId)
  revalidatePath('/student/tutor')
  return { success: 'Thanks — this answer was sent to your teacher for review.' }
}

/** Student deletes one of their own chats (data minimisation). */
export async function deleteChat(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireRole('student')
  const chatId = str(formData, 'chat_id')
  if (!chatId) return { error: 'Missing chat.' }
  const admin = createAdminClient()
  await admin.from('chats').delete().eq('id', chatId).eq('student_id', profile.id)
  revalidatePath('/student/tutor')
  return { success: 'Chat deleted.' }
}

/**
 * Record a practice attempt. Progress comes from these recorded attempts —
 * never from chat.
 */
export async function saveAttempt(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireRole('student')
  const subjectId = str(formData, 'subject_id')
  const chapterId = optStr(formData, 'chapter_id')
  const topicId = optStr(formData, 'topic_id')
  const source = str(formData, 'source') || 'pyq'
  const questionRef = optStr(formData, 'question_ref')
  const questionText = optStr(formData, 'question_text')
  const expectedText = optStr(formData, 'expected_text')
  const correct = bool(formData, 'correct')
  if (!subjectId) return { error: 'Missing subject.' }

  const ctx = await getStudentContext(profile)
  if (!ctx || !ctx.subjects.some((s) => s.id === subjectId)) {
    return { error: 'This subject is not enabled for you.' }
  }

  // Guard: topic must not be excluded by the teacher.
  if (topicId) {
    const overrides = await getTopicOverrideMap(ctx.schoolClassId, subjectId)
    if (overrides.get(topicId) === 'excluded') {
      return { error: 'This topic is not included for your class.' }
    }
  }

  const admin = createAdminClient()
  await admin.from('practice_attempts').insert({
    student_id: profile.id,
    subject_id: subjectId,
    chapter_id: chapterId,
    topic_id: topicId,
    source: ['pyq', 'teacher_question', 'self'].includes(source) ? source : 'pyq',
    question_ref: questionRef
      ? questionRef.slice(0, 200)
      : null,
    correct
  })

  // A self-marked miss on an identifiable question lands in the Mistake
  // Notebook (same behaviour as level-check and pop-quiz misses). Ownership is
  // by construction: every row is keyed to the signed-in student's id.
  if (!correct && questionRef && questionText) {
    const practiceRef = `${source}:${questionRef}`.slice(0, 200)
    const { data: existingMistake } = await admin
      .from('mistake_notebook')
      .select('id, resolved')
      .eq('student_id', profile.id)
      .eq('practice_ref', practiceRef)
      .maybeSingle()
    if (!existingMistake) {
      const { error: mistakeErr } = await admin.from('mistake_notebook').insert({
        student_id: profile.id,
        subject_id: subjectId,
        chapter_id: chapterId,
        topic_id: topicId,
        prompt: questionText.slice(0, 500),
        expected: expectedText ? expectedText.slice(0, 500) : null,
        given: null,
        explanation: null,
        source: 'practice',
        practice_ref: practiceRef
      })
      if (mistakeErr && mistakeErr.code !== '23505') {
        // Notebook save is best-effort; the attempt itself is already recorded.
        console.error('mistake_notebook_practice_insert_failed', mistakeErr.message)
      }
    } else if (existingMistake.resolved) {
      // Missed the same question again after clearing it — reopen it.
      await admin
        .from('mistake_notebook')
        .update({ resolved: false, resolved_at: null, updated_at: new Date().toISOString() })
        .eq('id', existingMistake.id)
        .eq('student_id', profile.id)
    }
  }

  // A CORRECT recorded attempt on the same question clears an open mistake —
  // this is the only self-paced path that clears a practice-source mistake
  // (self-marking inside the notebook never clears anything).
  if (correct && questionRef) {
    const practiceRef = `${source}:${questionRef}`.slice(0, 200)
    await admin
      .from('mistake_notebook')
      .update({ resolved: true, resolved_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq('student_id', profile.id)
      .eq('practice_ref', practiceRef)
      .eq('resolved', false)
  }

  revalidatePath('/student/progress')
  revalidatePath('/student/mistakes')
  revalidatePath('/student')
  return {
    success: correct
      ? 'Recorded — well done! ✅'
      : 'Recorded — added to your mistake notebook for a quick review. 💪'
  }
}

/** Submit an assignment/quiz. MCQs auto-grade; subjective answers go to the teacher. */
export async function submitAssignment(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireRole('student')
  const assignmentId = str(formData, 'assignment_id')
  if (!assignmentId) return { error: 'Missing assignment.' }

  const admin = createAdminClient()
  const { data: assignment } = await admin
    .from('assignments')
    .select('id, school_class_id, school_id, status')
    .eq('id', assignmentId)
    .maybeSingle()
  if (!assignment) return { error: 'Assignment not found.' }
  if (assignment.status !== 'open') return { error: 'This assignment is closed.' }

  const { data: enr } = await admin
    .from('enrollments')
    .select('id')
    .eq('student_id', profile.id)
    .eq('school_class_id', assignment.school_class_id)
    .eq('status', 'active')
    .maybeSingle()
  if (!enr) return { error: 'You are not enrolled in this class.' }

  const { data: existing } = await admin
    .from('submissions')
    .select('id')
    .eq('assignment_id', assignmentId)
    .eq('student_id', profile.id)
    .maybeSingle()
  if (existing) return { error: 'You have already submitted this assignment.' }

  const { data: questions } = await admin
    .from('assignment_questions')
    .select('id, kind, options, correct_option, marks, topic_id')
    .eq('assignment_id', assignmentId)
    .order('position')

  let score = 0
  let totalMarks = 0
  let hasSubjective = false
  const answers: {
    question_id: string
    answer_text: string | null
    selected_option: number | null
    correct: boolean | null
    marks_awarded: number | null
  }[] = []
  const attempts: {
    student_id: string
    subject_id: string
    chapter_id: string | null
    topic_id: string | null
    source: string
    question_ref: string
    correct: boolean
  }[] = []

  const { data: subj } = await admin
    .from('assignments')
    .select('subject_id')
    .eq('id', assignmentId)
    .maybeSingle()

  for (const q of questions ?? []) {
    totalMarks += q.marks ?? 1
    if (q.kind === 'mcq') {
      const raw = str(formData, `question_${q.id}`)
      const selected = raw === '' ? null : Number(raw)
      const correct = selected !== null && selected === (q.correct_option ?? -1)
      const awarded = correct ? (q.marks ?? 1) : 0
      score += awarded
      answers.push({
        question_id: q.id,
        answer_text: null,
        selected_option: selected,
        correct,
        marks_awarded: awarded
      })
      if (q.topic_id && selected !== null && subj) {
        attempts.push({
          student_id: profile.id,
          subject_id: subj.subject_id,
          chapter_id: null,
          topic_id: q.topic_id,
          source: 'assignment',
          question_ref: q.id,
          correct
        })
      }
    } else {
      hasSubjective = true
      answers.push({
        question_id: q.id,
        answer_text: optStr(formData, `question_${q.id}`) ?? '',
        selected_option: null,
        correct: null,
        marks_awarded: null
      })
    }
  }

  const { data: submission, error: subErr } = await admin
    .from('submissions')
    .insert({
      assignment_id: assignmentId,
      student_id: profile.id,
      status: hasSubjective ? 'submitted' : 'graded',
      score: hasSubjective ? null : score,
      graded_at: hasSubjective ? null : new Date().toISOString()
    })
    .select('id')
    .single()
  if (subErr || !submission) return { error: 'Could not save your submission. Please try again.' }

  await admin.from('submission_answers').insert(answers.map((a) => ({ ...a, submission_id: submission.id })))
  if (attempts.length > 0) await admin.from('practice_attempts').insert(attempts)

  revalidatePath('/student/assignments')
  revalidatePath('/student/progress')
  return {
    success: hasSubjective
      ? 'Submitted! Your teacher will review the written answers.'
      : `Submitted! Auto-scored: ${score}/${totalMarks}.`
  }
}

/**
 * Re-answer a notebook mistake. A mistake clears ONLY when the answer is
 * actually correct:
 *  - MCQ mistakes (pop quizzes, chapter tests, papers) are checked exactly;
 *  - short-answer mistakes are checked against the stored key with the same
 *    deterministic grader used in level checks;
 *  - practice-source mistakes with no machine-checkable key cannot be cleared
 *    here on purpose — re-solve the question on the Practice page and record a
 *    correct attempt; that is what clears it.
 * Revealing the expected answer or self-marking never clears a mistake.
 */
export async function retestMistake(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireRole('student')
  const id = str(formData, 'mistake_id')
  const answer = str(formData, 'answer')
  if (!id) return { error: 'Missing entry.' }
  if (!answer) return { error: 'Choose or type an answer first.' }

  const admin = createAdminClient()
  const { data: row } = await admin
    .from('mistake_notebook')
    .select('id, prompt, subject_id, chapter_id, topic_id, question_id, practice_ref, given, resolved')
    .eq('id', id)
    .eq('student_id', profile.id)
    .maybeSingle()
  if (!row) return { error: 'Entry not found.' }
  if (row.resolved) return { error: 'This mistake is already conquered.' }

  let correct = false
  let expectedText = ''

  if (row.question_id) {
    // Quiz-sourced mistake (pop quiz / level check / paper): server-checked.
    const { data: q } = await admin
      .from('quiz_questions')
      .select('prompt, options, correct_index, model_answer, explanation')
      .eq('id', row.question_id)
      .maybeSingle()
    if (q && Array.isArray(q.options) && q.correct_index != null) {
      const selected = Number(answer)
      if (!Number.isInteger(selected) || selected < 0 || selected >= q.options.length) {
        return { error: 'Pick one of the listed options.' }
      }
      correct = selected === q.correct_index
      expectedText = String(q.options[q.correct_index] ?? '')
    } else if (q?.model_answer) {
      correct = gradeShortAnswer(q.model_answer, answer)
      expectedText = q.model_answer
    } else {
      return { error: 'This question has no checkable key — re-solve it from your topic page instead.' }
    }
  } else if (row.practice_ref?.startsWith('paper:')) {
    // Paper question: check against the paper snapshot (ownership re-verified
    // through the paper row).
    const paperQuestionId = row.practice_ref.slice('paper:'.length)
    const { data: pq } = await admin
      .from('practice_paper_questions')
      .select('prompt, options, correct_index, model_answer, auto_gradable, practice_papers(student_id)')
      .eq('id', paperQuestionId)
      .maybeSingle()
    const owner = (pq?.practice_papers as unknown as { student_id: string } | null)?.student_id
    if (!pq || owner !== profile.id) return { error: 'Question not found.' }
    if (Array.isArray(pq.options) && pq.correct_index != null) {
      const selected = Number(answer)
      if (!Number.isInteger(selected) || selected < 0 || selected >= pq.options.length) {
        return { error: 'Pick one of the listed options.' }
      }
      correct = selected === pq.correct_index
      expectedText = String(pq.options[pq.correct_index] ?? '')
    } else if (pq?.auto_gradable && pq.model_answer) {
      correct = gradeShortAnswer(pq.model_answer, answer)
      expectedText = pq.model_answer
    } else {
      return { error: 'This paper question was withheld from automatic grading — check it with your teacher or the tutor.' }
    }
  } else {
    return {
      error:
        'This one is checked by re-solving it: open it on the Practice page, solve it again and record “I solved it” — a correct recorded attempt is what clears the mistake.'
    }
  }

  if (!correct) {
    await admin
      .from('mistake_notebook')
      .update({ given: answer.slice(0, 500), updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('student_id', profile.id)
    revalidatePath('/student/mistakes')
    return { error: 'Not yet correct — read the expected answer below and try once more. The mistake stays open until you get it right.' }
  }

  const { error } = await admin
    .from('mistake_notebook')
    .update({ resolved: true, resolved_at: new Date().toISOString(), given: answer.slice(0, 500), updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('student_id', profile.id)
  if (error) return { error: 'Could not update the entry.' }

  // The clearing event is a real recorded attempt — progress stays canonical.
  if (row.subject_id) {
    await admin.from('practice_attempts').insert({
      student_id: profile.id,
      subject_id: row.subject_id,
      chapter_id: row.chapter_id,
      topic_id: row.topic_id,
      source: 'self',
      question_ref: row.practice_ref ?? `mistake:${row.id}`,
      correct: true
    })
  }
  revalidatePath('/student/mistakes')
  revalidatePath('/student/progress')
  revalidatePath('/student')
  return { success: 'Correct — this mistake is conquered. It stays in your notebook under "conquered".' }
}
