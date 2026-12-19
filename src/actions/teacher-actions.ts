'use server'

import { revalidatePath } from 'next/cache'
import { requireRole } from '@/lib/auth'
import { getTeacherAssignments, requireTeacherAssignment } from '@/lib/data'
import { createAdminClient } from '@/lib/supabase/admin'
import { audit } from '@/lib/audit'
import { num, optStr, str } from '@/lib/form'
import { syncNoteChunk, removeNoteChunk, syncReviewChunk } from '@/lib/rag-sync'
import type { ActionState } from '@/lib/types'

/** Teacher marks a topic included / excluded / emphasized for ONE class only. */
export async function setTopicOverride(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireRole('teacher')
  const schoolClassId = str(formData, 'school_class_id')
  const subjectId = str(formData, 'subject_id')
  const topicId = str(formData, 'topic_id')
  const state = str(formData, 'state')
  if (!schoolClassId || !subjectId || !topicId) return { error: 'Missing topic information.' }

  // Verify this teacher actually teaches this class+subject.
  const admin = createAdminClient()
  const { data: owns } = await admin
    .from('teacher_assignments')
    .select('id')
    .eq('teacher_id', profile.id)
    .eq('school_class_id', schoolClassId)
    .eq('subject_id', subjectId)
    .maybeSingle()
  if (!owns) return { error: 'You are not assigned to this class and subject.' }

  if (state === 'reset') {
    await admin
      .from('topic_overrides')
      .delete()
      .eq('school_class_id', schoolClassId)
      .eq('topic_id', topicId)
  } else if (['included', 'excluded', 'emphasized'].includes(state)) {
    const { data: sc } = await admin
      .from('school_classes')
      .select('school_id')
      .eq('id', schoolClassId)
      .maybeSingle()
    await admin.from('topic_overrides').upsert(
      {
        school_class_id: schoolClassId,
        subject_id: subjectId,
        topic_id: topicId,
        teacher_id: profile.id,
        school_id: (sc?.school_id as string) ?? profile.school_id,
        state,
        updated_at: new Date().toISOString()
      },
      { onConflict: 'school_class_id,topic_id' }
    )
    await audit({
      actorId: profile.id,
      schoolId: profile.school_id,
      action: `topics.${state}`,
      entity: 'topic_overrides',
      entityId: topicId,
      details: { school_class_id: schoolClassId, subject_id: subjectId, state }
    })
  } else {
    return { error: 'Invalid state.' }
  }

  revalidatePath('/teacher/topics')
  revalidatePath('/teacher')
  return { success: 'Topic list updated for this class. (Master curriculum unchanged.)' }
}

/** Create or update a class-specific note / practice question. */
export async function upsertNote(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireRole('teacher')
  const noteId = optStr(formData, 'note_id')
  const assignmentId = str(formData, 'assignment_id')
  const chapterId = optStr(formData, 'chapter_id')
  const topicId = optStr(formData, 'topic_id')
  const kind = str(formData, 'kind') === 'practice_question' ? 'practice_question' : 'note'
  const title = str(formData, 'title')
  const body = str(formData, 'body')
  const publish = str(formData, 'publish') === '1'

  if (title.length < 3) return { error: 'Title is too short.' }
  if (body.length < 3) return { error: 'Content is too short.' }

  const admin = createAdminClient()
  const { data: owns } = await admin
    .from('teacher_assignments')
    .select('id, school_id, school_class_id, subject_id')
    .eq('teacher_id', profile.id)
    .eq('id', assignmentId)
    .maybeSingle()
  if (!owns) return { error: 'You are not assigned to this class and subject.' }
  const schoolClassId = owns.school_class_id
  const subjectId = owns.subject_id

  const payload = {
    school_class_id: schoolClassId,
    subject_id: subjectId,
    chapter_id: chapterId,
    topic_id: topicId,
    kind,
    title,
    body,
    status: publish ? ('published' as const) : ('draft' as const)
  }

  let saved: { id: string } | null = null
  if (noteId) {
    const { data } = await admin
      .from('school_notes')
      .update(payload)
      .eq('id', noteId)
      .eq('author_id', profile.id)
      .select('id')
      .single()
    saved = data
  } else {
    const { data } = await admin
      .from('school_notes')
      .insert({ ...payload, school_id: owns.school_id, author_id: profile.id })
      .select('id')
      .single()
    saved = data
  }
  if (!saved) return { error: 'Could not save the note.' }

  // Published notes/practice questions become searchable school-scoped material.
  if (payload.status === 'published') {
    await syncNoteChunk({
      id: saved.id,
      school_id: owns.school_id,
      subject_id: subjectId,
      chapter_id: chapterId,
      topic_id: topicId,
      kind,
      title,
      body
    })
  } else {
    await removeNoteChunk(saved.id)
  }

  await audit({
    actorId: profile.id,
    schoolId: profile.school_id,
    action: 'notes.upsert',
    entity: 'school_notes',
    entityId: saved.id,
    details: { kind, published: payload.status === 'published' }
  })

  revalidatePath('/teacher/notes')
  return { success: publish ? 'Saved and published — students and the tutor can see it.' : 'Saved as draft.' }
}

export async function archiveNote(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireRole('teacher')
  const noteId = str(formData, 'note_id')
  const admin = createAdminClient()
  const { data } = await admin
    .from('school_notes')
    .update({ status: 'archived' })
    .eq('id', noteId)
    .eq('author_id', profile.id)
    .select('id')
    .single()
  if (data) await removeNoteChunk(noteId)
  revalidatePath('/teacher/notes')
  return { success: 'Note archived.' }
}

/** Create an assignment/quiz for one of the teacher's classes. */
export async function createAssignment(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireRole('teacher')
  const assignmentId = str(formData, 'assignment_id')
  const title = str(formData, 'title')
  const description = optStr(formData, 'description')
  const dueAt = optStr(formData, 'due_at')

  if (title.length < 3) return { error: 'Title is too short.' }
  const admin = createAdminClient()
  const { data: owns } = await admin
    .from('teacher_assignments')
    .select('id, school_id, school_class_id, subject_id')
    .eq('teacher_id', profile.id)
    .eq('id', assignmentId)
    .maybeSingle()
  if (!owns) return { error: 'You are not assigned to this class and subject.' }
  const schoolClassId = owns.school_class_id
  const subjectId = owns.subject_id

  const { error } = await admin.from('assignments').insert({
    school_id: owns.school_id,
    school_class_id: schoolClassId,
    subject_id: subjectId,
    created_by: profile.id,
    title,
    description,
    due_at: dueAt
  })
  if (error) return { error: 'Could not create the assignment.' }
  revalidatePath('/teacher/assignments')
  return { success: 'Assignment created. Now add questions from the assignments list.' }
}

export async function setAssignmentStatus(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireRole('teacher')
  const assignmentId = str(formData, 'assignment_id')
  const status = str(formData, 'status') === 'closed' ? 'closed' : 'open'
  const admin = createAdminClient()
  await admin
    .from('assignments')
    .update({ status })
    .eq('id', assignmentId)
    .eq('created_by', profile.id)
  revalidatePath('/teacher/assignments')
  revalidatePath(`/teacher/assignments/${assignmentId}`)
  return { success: status === 'closed' ? 'Assignment closed.' : 'Assignment re-opened.' }
}

/** Add a question (MCQ auto-graded or subjective, teacher-reviewed). */
export async function addQuestion(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireRole('teacher')
  const assignmentId = str(formData, 'assignment_id')
  const kind = str(formData, 'kind') === 'subjective' ? 'subjective' : 'mcq'
  const questionText = str(formData, 'question_text')
  const optionsRaw = str(formData, 'options')
  const correctOption = num(formData, 'correct_option')
  const marks = num(formData, 'marks') ?? 1
  const topicId = optStr(formData, 'topic_id')

  if (questionText.length < 5) return { error: 'Question text is too short.' }
  if (kind === 'mcq') {
    const opts = optionsRaw.split('\n').map((s) => s.trim()).filter(Boolean)
    if (opts.length < 2 || opts.length > 6) return { error: 'MCQ needs 2–6 options (one per line).' }
    if (correctOption === null || correctOption < 1 || correctOption > opts.length) {
      return { error: 'Correct option must be a number between 1 and the number of options.' }
    }
  }

  const admin = createAdminClient()
  const { data: assignment } = await admin
    .from('assignments')
    .select('id, created_by, subject_id')
    .eq('id', assignmentId)
    .eq('created_by', profile.id)
    .maybeSingle()
  if (!assignment) return { error: 'Assignment not found.' }

  const { data: count } = await admin
    .from('assignment_questions')
    .select('id', { count: 'exact', head: true })
    .eq('assignment_id', assignmentId)

  const { error } = await admin.from('assignment_questions').insert({
    assignment_id: assignmentId,
    topic_id: topicId,
    kind,
    question_text: questionText,
    options:
      kind === 'mcq'
        ? optionsRaw.split('\n').map((s) => s.trim()).filter(Boolean)
        : null,
    correct_option: kind === 'mcq' ? (correctOption ?? 1) - 1 : null,
    marks: Math.min(Math.max(marks, 1), 100),
    position: (count ?? 0) as number
  })
  if (error) return { error: 'Could not add the question.' }
  revalidatePath(`/teacher/assignments/${assignmentId}`)
  return { success: 'Question added.' }
}

/** Grade the subjective answers of a submission. */
export async function gradeSubmission(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireRole('teacher')
  const submissionId = str(formData, 'submission_id')
  const feedback = optStr(formData, 'feedback')

  const admin = createAdminClient()
  const { data: submission } = await admin
    .from('submissions')
    .select('id, assignment_id, status, assignments!inner(id, created_by)')
    .eq('id', submissionId)
    .maybeSingle()
  const createdBy = (submission?.assignments as unknown as { created_by: string } | null)?.created_by
  if (!submission || createdBy !== profile.id) return { error: 'Submission not found.' }

  const { data: answers } = await admin
    .from('submission_answers')
    .select('id, question_id, submission_answers_correct:correct, marks_awarded')
    .eq('submission_id', submissionId)
  const { data: questions } = await admin
    .from('assignment_questions')
    .select('id, marks')
    .eq('assignment_id', submission.assignment_id)
  const marksMap = new Map((questions ?? []).map((q) => [q.id, q.marks ?? 1]))

  let total = 0
  for (const a of answers ?? []) {
    const qid = a.question_id
    const isSubjective = a.marks_awarded === null && a.submission_answers_correct === null
    let awarded = a.marks_awarded
    if (isSubjective) {
      const raw = num(formData, `marks_${a.id}`)
      if (raw === null) continue
      awarded = Math.min(Math.max(raw, 0), marksMap.get(qid) ?? 0)
    }
    if (typeof awarded === 'number') total += awarded
    await admin.from('submission_answers').update({ marks_awarded: awarded }).eq('id', a.id)
  }

  await admin
    .from('submissions')
    .update({ status: 'graded', score: total, feedback, graded_by: profile.id, graded_at: new Date().toISOString() })
    .eq('id', submissionId)
  await audit({
    actorId: profile.id,
    schoolId: profile.school_id,
    action: 'assignments.graded',
    entity: 'submissions',
    entityId: submissionId,
    details: { score: total }
  })

  revalidatePath(`/teacher/assignments/${submission.assignment_id}`)
  return { success: `Graded. Total score: ${total}.` }
}

/** Teacher resolves a flagged AI answer after review. */
export async function resolveFlag(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireRole('teacher')
  const messageId = str(formData, 'message_id')
  const reviewNote = optStr(formData, 'review_note')

  const admin = createAdminClient()
  const { data: msg } = await admin
    .from('messages')
    .select('id, chat_id, chats!inner(student_id, school_class_id, subject_id)')
    .eq('id', messageId)
    .eq('flag_status', 'flagged')
    .maybeSingle()
  const chat = msg?.chats as unknown as { student_id: string; school_class_id: string; subject_id: string } | null
  if (!msg || !chat) return { error: 'Flagged message not found.' }

  // Verify the teacher teaches this student's class + subject.
  const { data: owns } = await admin
    .from('teacher_assignments')
    .select('id')
    .eq('teacher_id', profile.id)
    .eq('school_class_id', chat.school_class_id)
    .eq('subject_id', chat.subject_id)
    .maybeSingle()
  if (!owns) return { error: 'This question belongs to a class you do not teach.' }

  await admin
    .from('messages')
    .update({ flag_status: 'resolved', review_note: reviewNote })
    .eq('id', messageId)
  revalidatePath('/teacher/review')
  return { success: 'Flag resolved.' }
}

// ---------------------------------------------------------------------------
// Roster management: teachers add or remove students in classes they teach.
// Accounts the teacher creates get a one-time password to share in person.
// ---------------------------------------------------------------------------

function tempPassword(): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789'
  let s = ''
  for (let i = 0; i < 5; i++) s += alphabet[Math.floor(Math.random() * alphabet.length)]
  return `Kritin@${s}${Math.floor(Math.random() * 90 + 10)}`
}

export async function teacherAddStudent(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireRole('teacher')
  const assignmentId = str(formData, 'assignment_id')
  const fullName = str(formData, 'full_name').trim()
  const email = str(formData, 'email').trim().toLowerCase()
  const roll = (optStr(formData, 'roll_number') ?? '').trim()

  if (fullName.length < 2) return { error: 'Please enter the student full name.' }
  if (!email.includes('@') || email.length < 5) return { error: 'Please enter a valid email.' }

  const assignment = await requireTeacherAssignment(profile, assignmentId)
  if (!assignment) return { error: 'You are not assigned to this class.' }

  const admin = createAdminClient()
  const { data: existing } = await admin
    .from('profiles')
    .select('id, role, school_id')
    .eq('email', email)
    .maybeSingle()

  let studentId: string
  let oneTimePassword: string | null = null

  if (!existing) {
    oneTimePassword = tempPassword()
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email,
      password: oneTimePassword,
      email_confirm: true,
      user_metadata: { full_name: fullName }
    })
    if (createErr || !created?.user) {
      const msg = createErr?.message ?? ''
      if (msg.includes('already been registered') || msg.includes('already exists')) {
        return { error: 'An account with this email already exists — the student should sign in instead.' }
      }
      return { error: 'Could not create the account. Please try again later.' }
    }
    const { error: profileErr } = await admin.from('profiles').insert({
      id: created.user.id,
      email,
      full_name: fullName,
      role: 'student',
      school_id: assignment.schoolId,
      roll_number: roll || null,
      guardian_consent: false
    })
    if (profileErr) {
      try {
        await admin.auth.admin.deleteUser(created.user.id)
      } catch {
        /* ignore */
      }
      return { error: 'Could not finish setup. Please try again later.' }
    }
    studentId = created.user.id
  } else {
    if (existing.role !== 'student') return { error: 'That email belongs to a staff account.' }
    if (existing.school_id !== assignment.schoolId) return { error: 'That student belongs to a different school.' }
    studentId = existing.id
  }

  const { data: enr } = await admin
    .from('enrollments')
    .select('id, status')
    .eq('student_id', studentId)
    .eq('school_class_id', assignment.schoolClassId)
    .maybeSingle()
  if (enr) {
    if (enr.status !== 'active') {
      await admin.from('enrollments').update({ status: 'active' }).eq('id', enr.id)
    }
  } else {
    await admin.from('enrollments').insert({
      school_id: assignment.schoolId,
      student_id: studentId,
      school_class_id: assignment.schoolClassId,
      status: 'active'
    })
  }

  await audit({
    actorId: profile.id,
    schoolId: assignment.schoolId,
    action: 'enrollments.teacher_upserted',
    entity: 'enrollments',
    entityId: studentId,
    details: { assignment: assignmentId, email }
  })
  revalidatePath(`/teacher/class/${assignmentId}`)

  const classLabel = `${assignment.className} ${assignment.section}`
  return oneTimePassword
    ? {
        success: `${fullName} added to ${classLabel}. Share the one-time password below.`,
        data: { temp_password: oneTimePassword, email }
      }
    : { success: `${fullName} is now enrolled in ${classLabel}.` }
}

export async function teacherRemoveStudent(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireRole('teacher')
  const assignmentId = str(formData, 'assignment_id')
  const studentId = str(formData, 'student_id')

  const assignment = await requireTeacherAssignment(profile, assignmentId)
  if (!assignment) return { error: 'You are not assigned to this class.' }

  const admin = createAdminClient()
  const { error } = await admin
    .from('enrollments')
    .update({ status: 'removed' })
    .eq('student_id', studentId)
    .eq('school_class_id', assignment.schoolClassId)
    .eq('status', 'active')
  if (error) return { error: 'Could not remove the student. Please try again.' }

  await audit({
    actorId: profile.id,
    schoolId: assignment.schoolId,
    action: 'enrollments.teacher_removed',
    entity: 'enrollments',
    entityId: studentId,
    details: { assignment: assignmentId }
  })
  revalidatePath(`/teacher/class/${assignmentId}`)
  return { success: 'Student removed from this class. Their past work is kept for records.' }
}

// ---------------------------------------------------------------------------
// Topic deadlines (per class section) and AI-answer reviews with labels.
// ---------------------------------------------------------------------------

export async function setTopicDeadline(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireRole('teacher')
  const assignmentId = str(formData, 'assignment_id')
  const topicId = str(formData, 'topic_id')
  const dueRaw = str(formData, 'due_at')
  const assignment = await requireTeacherAssignment(profile, assignmentId)
  if (!assignment) return { error: 'You do not teach this class.' }
  if (!topicId) return { error: 'Missing topic.' }
  const due = new Date(dueRaw)
  if (Number.isNaN(due.getTime())) return { error: 'Please pick a valid date and time.' }

  const admin = createAdminClient()
  const { data: topic } = await admin
    .from('topics')
    .select('id, title, chapters(subject_id)')
    .eq('id', topicId)
    .maybeSingle()
  const subjectId = (topic?.chapters as unknown as { subject_id: string } | null)?.subject_id
  if (!topic || subjectId !== assignment.subjectId) {
    return { error: 'That topic does not belong to your subject.' }
  }

  const dueIso = due.toISOString()
  const { error } = await admin
    .from('topic_deadlines')
    .upsert(
      {
        school_id: assignment.schoolId,
        school_class_id: assignment.schoolClassId,
        subject_id: assignment.subjectId,
        topic_id: topicId,
        due_at: dueIso,
        created_by: profile.id,
        updated_at: new Date().toISOString()
      },
      { onConflict: 'school_class_id,topic_id' }
    )
  if (error) return { error: 'Could not save the deadline.' }
  await audit({
    actorId: profile.id,
    schoolId: assignment.schoolId,
    action: 'topic_deadlines.set',
    entity: 'topic_deadlines',
    entityId: topicId,
    details: { topic: topic.title, due_at: dueIso, class: assignment.className }
  })
  revalidatePath(`/teacher/class/${assignmentId}`)
  revalidatePath('/student/learn')
  revalidatePath('/student/progress')
  return { success: `Deadline set for “${topic.title}”.` }
}

const REVIEW_LABELS = ['board_aligned', 'competitive', 'supplementary'] as const

export async function reviewAiAnswer(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireRole('teacher')
  const messageId = optStr(formData, 'message_id')
  const answerKey = optStr(formData, 'answer_key')
  const verdictRaw = str(formData, 'verdict')
  const labelRaw = str(formData, 'label')
  const correction = optStr(formData, 'correction')
  const note = optStr(formData, 'note')

  if (!messageId && !answerKey) return { error: 'Missing the answer to review.' }
  if (!['approved', 'corrected', 'rejected'].includes(verdictRaw)) {
    return { error: 'Please choose whether the answer is correct, needs a correction, or is wrong.' }
  }
  const label = REVIEW_LABELS.includes(labelRaw as (typeof REVIEW_LABELS)[number]) ? labelRaw : null
  if (verdictRaw === 'approved' && labelRaw && !label) {
    return { error: 'Label must be board-aligned, competitive-exam-focused or supplementary.' }
  }
  if (verdictRaw === 'corrected' && !correction) {
    return { error: 'Please write the correction so students and the tutor can learn from it.' }
  }

  const assignments = await getTeacherAssignments(profile)
  const pairs = new Set(assignments.map((a) => `${a.schoolClassId}:${a.subjectId}`))
  let subjectId: string | null = null
  let schoolId: string | null = assignments[0]?.schoolId ?? profile.school_id ?? null
  let boardId: string | null = null

  const admin = createAdminClient()
  if (messageId) {
    const { data: message } = await admin
      .from('messages')
      .select('id, chat_id, chats(school_class_id, subject_id, school_classes(classes(board_id)))')
      .eq('id', messageId)
      .maybeSingle()
    const chat = message?.chats as unknown as
      | { school_class_id: string; subject_id: string; school_classes: { classes: { board_id: string | null } | null } | null }
      | null
    if (!message || !chat) return { error: 'Answer not found.' }
    if (!pairs.has(`${chat.school_class_id}:${chat.subject_id}`)) {
      return { error: 'This answer belongs to a class you do not teach.' }
    }
    subjectId = chat.subject_id
    boardId = chat.school_classes?.classes?.board_id ?? null
  } else if (answerKey) {
    const { data: stored } = await admin
      .from('answer_store')
      .select('id, subject_id')
      .eq('question_key', answerKey)
      .maybeSingle()
    if (!stored) return { error: 'Stored answer not found.' }
    if (!assignments.some((a) => a.subjectId === stored.subject_id)) {
      return { error: 'This stored answer belongs to a subject you do not teach.' }
    }
    subjectId = stored.subject_id
  }

  const { data: reviewRow, error } = await admin
    .from('teacher_reviews')
    .insert({
      teacher_id: profile.id,
      school_id: schoolId,
      subject_id: subjectId,
      board_id: boardId,
      message_id: messageId,
      answer_key: answerKey,
      verdict: verdictRaw as 'approved' | 'corrected' | 'rejected',
      label: label as 'board_aligned' | 'competitive' | 'supplementary' | null,
      correction,
      note
    })
    .select('id')
    .single()
  const reviewRowId: string = reviewRow?.id ?? ''
  if (error) return { error: 'Could not save the review.' }
  await audit({
    actorId: profile.id,
    schoolId: schoolId ?? undefined,
    action: 'teacher_reviews.created',
    entity: 'teacher_reviews',
    entityId: messageId ?? answerKey ?? undefined,
    details: { verdict: verdictRaw, label }
  })

  // A teacher's own correction text becomes a grounded retrieval source for
  // this school+subject (chunks.review_id keeps it traceable to this review).
  // Approved/rejected verdicts are never indexed as material. Best-effort:
  // the review is already saved, so an indexing failure is logged, not thrown.
  if (verdictRaw === 'corrected' && correction && correction.trim() && subjectId) {
    let questionText: string | null = null
    if (messageId) {
      const { data: msg } = await admin
        .from('messages')
        .select('chat_id, content, role, created_at')
        .eq('id', messageId)
        .maybeSingle()
      if (msg) {
        // The reviewed message is the assistant's answer; find the student
        // question immediately before it for retrieval context.
        const { data: q } = await admin
          .from('messages')
          .select('content')
          .eq('chat_id', msg.chat_id)
          .eq('role', 'user')
          .lt('created_at', msg.created_at)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle()
        questionText = q?.content ?? null
      }
    } else if (answerKey) {
      const { data: stored } = await admin
        .from('answer_store')
        .select('question_text')
        .eq('question_key', answerKey)
        .maybeSingle()
      questionText = stored?.question_text ?? null
    }
    try {
      await syncReviewChunk({
        id: reviewRowId,
        school_id: schoolId,
        subject_id: subjectId,
        correction,
        label,
        question_text: questionText
      })
    } catch (err) {
      console.error('review_chunk_sync_failed', (err as Error).message)
    }
  }

  revalidatePath('/teacher/review')
  return {
    success:
      verdictRaw === 'approved'
        ? `Approved${label ? ' and labelled' : ''}. Students will now see this answer with its review label.`
        : verdictRaw === 'corrected'
          ? 'Correction recorded. The answer is marked as corrected — students see your correction label, and the tutor treats the correction as guidance.'
          : 'Marked as wrong. Students will not see this answer as approved.'
  }
}

/**
 * Resolve a student question flag (practice question / PYQ / paper question).
 * The flag's school must match the teacher's school (master admins can resolve
 * any) — never lets a teacher touch another school's triage queue.
 */
export async function resolveQuestionFlag(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireRole('teacher', 'school_admin', 'master_admin')
  const flagId = str(formData, 'flag_id')
  const reviewNote = optStr(formData, 'review_note') ?? ''
  if (!flagId) return { error: 'Missing flag.' }

  const admin = createAdminClient()
  const { data: flag } = await admin
    .from('question_flags')
    .select('id, school_id, status')
    .eq('id', flagId)
    .maybeSingle()
  if (!flag) return { error: 'Flag not found.' }
  if (profile.role !== 'master_admin' && flag.school_id && flag.school_id !== profile.school_id) {
    return { error: 'This flag belongs to another school.' }
  }
  const { error } = await admin
    .from('question_flags')
    .update({
      status: 'resolved',
      review_note: reviewNote || null,
      resolved_by: profile.id,
      resolved_at: new Date().toISOString()
    })
    .eq('id', flagId)
  if (error) return { error: 'Could not update the flag.' }
  revalidatePath('/teacher/review')
  return { success: 'Flag resolved — thanks for keeping the question bank accurate.' }
}
