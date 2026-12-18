'use server'

import { revalidatePath } from 'next/cache'
import { requireRole } from '@/lib/auth'
import { getStudentContext } from '@/lib/data'
import { createAdminClient } from '@/lib/supabase/admin'
import { str } from '@/lib/form'
import type { ActionState } from '@/lib/types'
import { recalculatePlan, recalculateStudentPlans } from '@/lib/exam-prep-data'
import type { SelfStatus } from '@/lib/exam-prep'

function fail(message: string): ActionState {
  return { error: message }
}

/**
 * Exam Preparation Mode actions. Every action is scoped to the signed-in
 * student's OWN plan rows (ownership re-checked in code, RLS as defence in
 * depth). Teachers' exam-priority input stays in the existing topic-override
 * system; nothing here lets a student touch another student's data.
 */

export async function createExamPlan(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireRole('student')
  const subjectId = str(formData, 'subject_id')
  const examDate = str(formData, 'exam_date')
  const dailyMinutes = Number(str(formData, 'daily_minutes') || '60')

  if (!subjectId) return fail('Choose a subject.')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(examDate)) return fail('Choose a valid exam date.')
  const exam = new Date(`${examDate}T00:00:00Z`)
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)
  if (exam.getTime() < new Date(`${tomorrow}T00:00:00Z`).getTime()) {
    return fail('The exam date must be at least tomorrow — you need at least one study day.')
  }
  if (!Number.isFinite(dailyMinutes) || dailyMinutes < 15 || dailyMinutes > 600) {
    return fail('Daily study time must be between 15 and 600 minutes.')
  }

  const admin = createAdminClient()
  // The subject must be one the student actually studies (their class offers it).
  const ctx = await getStudentContext(profile)
  if (!ctx || !ctx.subjects.some((s) => s.id === subjectId)) {
    return fail('That subject is not part of your study scope.')
  }

  const { data: existing } = await admin
    .from('exam_plans')
    .select('id, status')
    .eq('student_id', profile.id)
    .eq('subject_id', subjectId)
    .maybeSingle()
  if (existing?.status === 'active') return fail('You already have an active plan for this subject — open it below.')
  if (existing) {
    await admin.from('exam_plans').update({ exam_date: examDate, daily_minutes: Math.round(dailyMinutes), status: 'active', updated_at: new Date().toISOString() }).eq('id', existing.id)
    await recalculatePlan(existing.id)
    revalidatePath('/student/exam')
    return { success: 'Plan re-activated and recalculated.' }
  }

  const { data: plan, error } = await admin
    .from('exam_plans')
    .insert({ student_id: profile.id, subject_id: subjectId, exam_date: examDate, daily_minutes: Math.round(dailyMinutes) })
    .select('id')
    .single()
  if (error || !plan) return fail('Could not create the plan.')
  await recalculatePlan(plan.id)
  revalidatePath('/student/exam')
  return { success: 'Plan created. Mark what you have already covered below so the plan fits reality.' }
}

export async function updateExamPlanSettings(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireRole('student')
  const planId = str(formData, 'plan_id')
  const examDate = str(formData, 'exam_date')
  const dailyMinutes = Number(str(formData, 'daily_minutes') || '0')
  if (!planId) return fail('Missing plan.')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(examDate)) return fail('Choose a valid exam date.')
  if (!Number.isFinite(dailyMinutes) || dailyMinutes < 15 || dailyMinutes > 600) {
    return fail('Daily study time must be between 15 and 600 minutes.')
  }
  const admin = createAdminClient()
  const { data: plan } = await admin.from('exam_plans').select('id, student_id').eq('id', planId).maybeSingle()
  if (!plan || plan.student_id !== profile.id) return fail('Plan not found.')
  await admin
    .from('exam_plans')
    .update({ exam_date: examDate, daily_minutes: Math.round(dailyMinutes), updated_at: new Date().toISOString() })
    .eq('id', planId)
  await recalculatePlan(planId)
  revalidatePath(`/student/exam/${planId}`)
  return { success: 'Settings updated and the plan recalculated from today.' }
}

export async function setExamTopicStatus(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireRole('student')
  const planId = str(formData, 'plan_id')
  const topicId = str(formData, 'topic_id')
  const status = str(formData, 'status') as SelfStatus
  if (!planId || !topicId) return fail('Missing topic.')
  if (!['not_studied', 'needs_revision', 'confident', 'not_sure'].includes(status)) return fail('Unknown status.')

  const admin = createAdminClient()
  const { data: plan } = await admin.from('exam_plans').select('id, student_id').eq('id', planId).maybeSingle()
  if (!plan || plan.student_id !== profile.id) return fail('Plan not found.')

  const { error } = await admin
    .from('exam_topic_status')
    .upsert({ plan_id: planId, topic_id: topicId, status, updated_at: new Date().toISOString() }, { onConflict: 'plan_id,topic_id' })
  if (error) return fail('Could not save the status.')
  await recalculatePlan(planId)
  revalidatePath(`/student/exam/${planId}`)
  return {}
}

export async function markExamDayDone(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireRole('student')
  const planId = str(formData, 'plan_id')
  const dayId = str(formData, 'day_id')
  const undo = str(formData, 'undo') === '1'
  if (!planId || !dayId) return fail('Missing day.')
  const admin = createAdminClient()
  const { data: plan } = await admin.from('exam_plans').select('id, student_id, subject_id').eq('id', planId).maybeSingle()
  if (!plan || plan.student_id !== profile.id) return fail('Plan not found.')
  await admin.from('exam_plan_days').update({ status: undo ? 'planned' : 'done' }).eq('id', dayId).eq('plan_id', planId)
  if (!undo) await recalculatePlan(planId)
  revalidatePath(`/student/exam/${planId}`)
  return undo ? {} : { success: 'Marked done — the plan has been recalculated from tomorrow.' }
}

export async function recalculateExamPlan(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireRole('student')
  const planId = str(formData, 'plan_id')
  if (!planId) return fail('Missing plan.')
  const admin = createAdminClient()
  const { data: plan } = await admin.from('exam_plans').select('id, student_id').eq('id', planId).maybeSingle()
  if (!plan || plan.student_id !== profile.id) return fail('Plan not found.')
  await recalculatePlan(planId)
  revalidatePath(`/student/exam/${planId}`)
  return { success: 'Plan recalculated from today with your latest results and statuses.' }
}

export async function archiveExamPlan(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireRole('student')
  const planId = str(formData, 'plan_id')
  if (!planId) return fail('Missing plan.')
  const admin = createAdminClient()
  const { data: plan } = await admin.from('exam_plans').select('id, student_id').eq('id', planId).maybeSingle()
  if (!plan || plan.student_id !== profile.id) return fail('Plan not found.')
  await admin.from('exam_plans').update({ status: 'archived', updated_at: new Date().toISOString() }).eq('id', planId)
  revalidatePath('/student/exam')
  return { success: 'Plan archived. You can re-create it any time.' }
}

/**
 * Called by the learning route after a quiz submit: if the student has an
 * active plan for this subject, the fresh quiz evidence is folded into the
 * schedule (low score → topic re-prioritised). Best-effort: never fails the
 * quiz submission.
 */
export async function afterExamPlanQuizSubmit(studentId: string, subjectId: string): Promise<void> {
  try {
    await recalculateStudentPlans(studentId, subjectId)
  } catch (err) {
    console.error('exam_plan_quiz_hook_failed', (err as Error).message)
  }
}
