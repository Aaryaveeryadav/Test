'use client'

import { useActionState } from 'react'
import { ActionForm, SubmitButton } from '@/components/action-form'
import type { ActionState } from '@/lib/types'

/** Teacher adds a student to one of their classes; reveals a one-time password. */
export function AddStudentForm({
  action,
  assignmentId
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>
  assignmentId: string
}) {
  const [state, formAction] = useActionState(action, {})
  const temp = typeof state.data?.temp_password === 'string' ? state.data.temp_password : null
  const email = typeof state.data?.email === 'string' ? state.data.email : null
  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="assignment_id" value={assignmentId} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="add-student-name">
            Full name
          </label>
          <input id="add-student-name" name="full_name" required minLength={2} className="input" placeholder="Student name" />
        </div>
        <div>
          <label className="label" htmlFor="add-student-email">
            Email (this becomes their login)
          </label>
          <input id="add-student-email" name="email" type="email" required className="input" placeholder="student@example.com" />
        </div>
        <div>
          <label className="label" htmlFor="add-student-roll">
            Roll number (optional)
          </label>
          <input id="add-student-roll" name="roll_number" className="input" placeholder="e.g. 14" />
        </div>
      </div>
      {temp ? (
        <div role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
          <p className="font-semibold">Account created ✓</p>
          <p className="mt-1">
            Email: <code>{email}</code>
            <br />
            One-time password: <code className="font-mono font-bold">{temp}</code>
          </p>
          <p className="mt-1 text-xs">
            Share it with the student securely (in person) and ask them to change it after first login. It will not be
            shown again.
          </p>
        </div>
      ) : null}
      {state.error ? (
        <p role="alert" className="text-sm font-medium text-rose-600">
          {state.error}
        </p>
      ) : null}
      {state.success && !temp ? (
        <p role="status" className="text-sm font-medium text-emerald-700">
          {state.success}
        </p>
      ) : null}
      <SubmitButton>{temp ? 'Add another student' : 'Add student'}</SubmitButton>
    </form>
  )
}

/** Teacher removes a student from the class (enrollment marked removed). */
export function RemoveStudentButton({
  action,
  assignmentId,
  studentId,
  studentName
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>
  assignmentId: string
  studentId: string
  studentName: string
}) {
  const [state, formAction] = useActionState(action, {})
  return (
    <form action={formAction} className="inline">
      <input type="hidden" name="assignment_id" value={assignmentId} />
      <input type="hidden" name="student_id" value={studentId} />
      <SubmitButton variant="danger" className="!px-2 !py-1 text-xs">
        Remove
      </SubmitButton>
      {state.error ? <span className="ml-2 text-xs text-rose-600">{state.error}</span> : null}
      {state.success ? <span className="ml-2 text-xs text-emerald-700">{state.success}</span> : null}
      <span className="sr-only">Remove {studentName} from this class</span>
    </form>
  )
}
