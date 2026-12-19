import 'server-only'
import { cache } from 'react'
import { createAdminClient } from '@/lib/supabase/admin'
import type { TutorScope } from '@/lib/ai/tutor'
import type { Profile } from '@/lib/types'

// ---------------------------------------------------------------------------
// Student context
// ---------------------------------------------------------------------------

export interface StudentContext {
  schoolId: string
  schoolName: string
  /** School code, used to flag demo-seeded schools in the UI. */
  schoolCode: string | null
  boardName: string
  grade: number
  schoolClassId: string
  className: string
  section: string
  academicYear: string
  subjects: { id: string; name: string; code: string }[]
}

/**
 * React.cache: the (app) layout and the page both call this during one
 * navigation — the DB round trips happen only ONCE per request.
 * The subjects ride in the SAME query as the enrollment (PostgREST nested
 * embedding through school_classes → class_subjects → subjects), so the whole
 * student context costs a single round trip instead of two serial ones.
 */
export const getStudentContext = cache(async function getStudentContext(
  profile: Profile
): Promise<StudentContext | null> {
  const admin = createAdminClient()

  // Independent (open-access) learners have no enrollment. Their study context
  // comes from the platform's open school — its first active class section and
  // the subjects offered there. Switching open access off hides the section.
  if (profile.independent) {
    const { data: settings } = await admin
      .from('platform_settings')
      .select('open_access_enabled, open_school_id')
      .eq('id', 1)
      .maybeSingle()
    if (!settings?.open_access_enabled || !settings.open_school_id) return null
    // Pick the lowest-grade active section deterministically (sections seeded in
    // one statement share created_at, so created_at alone cannot break ties).
    const { data: openClasses } = await admin
      .from('school_classes')
      .select(
        `id, section, academic_year, school_id,
         schools(name, status, code),
         classes(id, grade, label, boards(name)),
         class_subjects(subjects(id, name, code, status))`
      )
      .eq('school_id', settings.open_school_id)
      .eq('status', 'active')
      .order('created_at')
    type OpenSectionRow = {
      id: string
      section: string
      academic_year: string
      school_id: string
      schools: { name: string; status: string; code: string | null }
      classes: { id: string; grade: number; label: string | null; boards: { name: string } | null }
      class_subjects: { subjects: { id: string; name: string; code: string; status: string } | null }[] | null
    }
    const ranked = (openClasses ?? []) as unknown as OpenSectionRow[]
    ranked.sort(
      (a, b) =>
        (a.classes?.grade ?? 99) - (b.classes?.grade ?? 99) ||
        a.academic_year.localeCompare(b.academic_year) ||
        a.id.localeCompare(b.id)
    )
    const sc = ranked[0] as unknown as
      | {
          id: string
          section: string
          academic_year: string
          school_id: string
          schools: { name: string; status: string; code: string | null }
          classes: { id: string; grade: number; label: string | null; boards: { name: string } | null }
          class_subjects: { subjects: { id: string; name: string; code: string; status: string } | null }[] | null
        }
      | undefined
    if (!sc || sc.schools.status !== 'active') return null
    const subjects = (sc.class_subjects ?? [])
      .map((row) => row.subjects)
      .filter((s): s is { id: string; name: string; code: string; status: string } => Boolean(s && s.status === 'active'))
      .sort((a, b) => a.name.localeCompare(b.name))
    return {
      schoolId: sc.school_id,
      schoolName: 'Open study',
      schoolCode: sc.schools.code ?? null,
      boardName: sc.classes.boards?.name ?? '—',
      grade: sc.classes.grade,
      schoolClassId: sc.id,
      className: sc.classes.label ?? `Class ${sc.classes.grade}`,
      section: sc.section,
      academicYear: sc.academic_year,
      subjects
    }
  }

  // Legacy path (two round trips): used as a self-healing fallback if the
  // single-query embedded shape below ever fails.
  const legacy = async (): Promise<StudentContext | null> => {
    const { data: enr } = await admin
      .from('enrollments')
      .select(
        `school_class_id, school_classes!inner(
          id, section, academic_year, school_id,
          schools(name, status),
          classes(id, grade, label, boards(name))
        )`
      )
      .eq('student_id', profile.id)
      .eq('status', 'active')
      .maybeSingle()
    if (!enr?.school_classes) return null
    const lsc = enr.school_classes as unknown as {
      id: string
      section: string
      academic_year: string
      school_id: string
      schools: { name: string; status: string; code: string | null }
      classes: { id: string; grade: number; label: string | null; boards: { name: string; code: string } | null }
    }
    if (lsc.schools.status !== 'active') return null
    const { data: cs } = await admin
      .from('class_subjects')
      .select('subjects(id, name, code, status)')
      .eq('school_class_id', lsc.id)
    const lSubjects = (cs ?? [])
      .map((row) => row.subjects as unknown as { id: string; name: string; code: string; status: string })
      .filter((s) => s && s.status === 'active')
      .sort((a, b) => a.name.localeCompare(b.name))
    return buildContext(lsc, lSubjects)
  }

  const buildContext = (
    sc: {
      id: string
      section: string
      academic_year: string
      school_id: string
      schools: { name: string; status: string; code: string | null }
      classes: { id: string; grade: number; label: string | null; boards: { name: string; code: string } | null }
    },
    subjects: { id: string; name: string; code: string }[]
  ): StudentContext => ({
    schoolId: sc.school_id,
    schoolName: sc.schools.name,
    schoolCode: sc.schools.code ?? null,
    boardName: sc.classes.boards?.name ?? '—',
    grade: sc.classes.grade,
    schoolClassId: sc.id,
    className: sc.classes.label ?? `Class ${sc.classes.grade}`,
    section: sc.section,
    academicYear: sc.academic_year,
    subjects
  })

  const { data: enr, error: enrError } = await admin
    .from('enrollments')
    .select(
      `school_class_id, school_classes!inner(
        id, section, academic_year, school_id,
        schools(name, status),
        classes(id, grade, label, boards(name)),
        class_subjects(subjects(id, name, code, status))
      )`
    )
    .eq('student_id', profile.id)
    .eq('status', 'active')
    .maybeSingle()

  if (enrError) {
    // Embedded shape rejected (e.g. schema drift) — retry the legacy path.
    console.error('student_context_embed_error', enrError.message)
    return legacy()
  }
  if (!enr?.school_classes) return null
  const sc = enr.school_classes as unknown as {
    id: string
    section: string
    academic_year: string
    school_id: string
    schools: { name: string; status: string; code: string | null }
    classes: { id: string; grade: number; label: string | null; boards: { name: string; code: string } | null }
    class_subjects: { subjects: { id: string; name: string; code: string; status: string } | null }[] | null
  }

  if (sc.schools.status !== 'active') return null

  // If the embed came back without a class_subjects array, fall back rather
  // than showing the student an empty subject list.
  if (!Array.isArray(sc.class_subjects)) return legacy()

  const subjects = (sc.class_subjects ?? [])
    .map((row) => row.subjects)
    .filter((s): s is { id: string; name: string; code: string; status: string } => Boolean(s && s.status === 'active'))
    .sort((a, b) => a.name.localeCompare(b.name))

  return buildContext(sc, subjects)
})

// ---------------------------------------------------------------------------
// Teacher assignments
// ---------------------------------------------------------------------------

export interface TeacherAssignment {
  id: string
  schoolClassId: string
  subjectId: string
  className: string
  section: string
  grade: number
  subjectName: string
  academicYear: string
  schoolId: string
}

export async function getTeacherAssignments(profile: Profile): Promise<TeacherAssignment[]> {
  const admin = createAdminClient()
  const { data } = await admin
    .from('teacher_assignments')
    .select(
      `id, school_id, school_class_id, subject_id,
       school_classes(id, section, academic_year, classes(grade, label)),
       subjects(name)`
    )
    .eq('teacher_id', profile.id)
    .order('created_at')

  return (data ?? []).map((row) => {
    const sc = row.school_classes as unknown as {
      id: string
      section: string
      academic_year: string
      classes: { grade: number; label: string | null } | null
    }
    return {
      id: row.id,
      schoolClassId: row.school_class_id,
      subjectId: row.subject_id,
      className: sc?.classes?.label ?? `Class ${sc?.classes?.grade ?? ''}`,
      section: sc?.section ?? '',
      grade: sc?.classes?.grade ?? 0,
      subjectName: (row.subjects as unknown as { name: string } | null)?.name ?? '',
      academicYear: sc?.academic_year ?? '',
      schoolId: row.school_id
    }
  })
}

/** Verify a teacher really teaches this class+subject before showing data. */
export async function requireTeacherAssignment(
  profile: Profile,
  assignmentId: string
): Promise<TeacherAssignment | null> {
  const all = await getTeacherAssignments(profile)
  return all.find((a) => a.id === assignmentId) ?? null
}

// ---------------------------------------------------------------------------
// Curriculum helpers
// ---------------------------------------------------------------------------

export interface ChapterWithTopics {
  id: string
  number: number
  title: string
  topics: { id: string; title: string; description: string | null }[]
}

export async function getSubjectChapters(subjectId: string): Promise<ChapterWithTopics[]> {
  const admin = createAdminClient()
  const { data: chapters } = await admin
    .from('chapters')
    .select('id, number, title, status, topics(id, title, description, status)')
    .eq('subject_id', subjectId)
    .order('number')

  return (chapters ?? [])
    .filter((c) => c.status === 'active')
    .map((c) => ({
      id: c.id,
      number: c.number,
      title: c.title,
      topics: ((c.topics ?? []) as { id: string; title: string; description: string | null; status: string }[])
        .filter((t) => t.status === 'active')
        .map((t) => ({ id: t.id, title: t.title, description: t.description }))
    }))
}

export async function getTopicOverrideMap(
  schoolClassId: string,
  subjectId: string
): Promise<Map<string, 'included' | 'excluded' | 'emphasized'>> {
  const admin = createAdminClient()
  const { data } = await admin
    .from('topic_overrides')
    .select('topic_id, state')
    .eq('school_class_id', schoolClassId)
    .eq('subject_id', subjectId)
  return new Map((data ?? []).map((row) => [row.topic_id, row.state]))
}

export interface SchoolSettings {
  retention_days: number
  mastery_threshold: number
  quiz_question_count: number
}

export async function getSchoolSettings(schoolId: string): Promise<SchoolSettings> {
  const admin = createAdminClient()
  const { data } = await admin.from('schools').select('settings').eq('id', schoolId).maybeSingle()
  const s = (data?.settings ?? {}) as Record<string, unknown>
  return {
    retention_days: typeof s.retention_days === 'number' ? s.retention_days : 90,
    mastery_threshold: typeof s.mastery_threshold === 'number' ? s.mastery_threshold : 70,
    quiz_question_count: typeof s.quiz_question_count === 'number' ? s.quiz_question_count : 3
  }
}

// ---------------------------------------------------------------------------
// Tutor scope (validates student access and builds the TutorScope)
// ---------------------------------------------------------------------------

export async function getTutorScope(
  profile: Profile,
  subjectId: string,
  chapterId: string | null
): Promise<TutorScope | null> {
  const ctx = await getStudentContext(profile)
  if (!ctx) return null
  const subject = ctx.subjects.find((s) => s.id === subjectId)
  if (!subject) return null // subject not enabled for this student

  // Chapters and topic overrides are independent — fetch them concurrently.
  const [chapters, overrides] = await Promise.all([
    getSubjectChapters(subjectId),
    getTopicOverrideMap(ctx.schoolClassId, subjectId)
  ])
  let chapter: ChapterWithTopics | null = null
  if (chapterId) {
    chapter = chapters.find((c) => c.id === chapterId) ?? null
    if (!chapter) return null // chapter not in this subject
  }
  const relevantChapters = chapter ? [chapter] : chapters
  const allowedTopics = relevantChapters.flatMap((c) =>
    c.topics
      .filter((t) => overrides.get(t.id) !== 'excluded')
      .map((t) => ({ id: t.id, title: t.title, emphasized: overrides.get(t.id) === 'emphasized' }))
  )
  const excludedTopicIds = relevantChapters.flatMap((c) =>
    c.topics.filter((t) => overrides.get(t.id) === 'excluded').map((t) => t.id)
  )

  return {
    schoolId: ctx.schoolId,
    schoolName: ctx.schoolName,
    boardName: ctx.boardName,
    grade: ctx.grade,
    subjectId,
    subjectName: subject.name,
    chapterId: chapter?.id ?? null,
    chapterTitle: chapter?.title ?? null,
    chapterNumber: chapter?.number ?? null,
    allowedTopics,
    excludedTopicIds,
    hasAnyEnabledTopic: allowedTopics.length > 0 || (chapters.some((c) => c.topics.length > 0) && chapter === null)
  }
}

// ---------------------------------------------------------------------------
// Labels
// ---------------------------------------------------------------------------

export async function getSubjectLabel(subjectId: string): Promise<string> {
  const admin = createAdminClient()
  const { data } = await admin
    .from('subjects')
    .select('name, code, classes(grade, boards(name))')
    .eq('id', subjectId)
    .maybeSingle()
  if (!data) return 'Subject'
  const cls = data.classes as unknown as { grade: number; boards: { name: string } | null } | null
  return `${cls?.boards?.name ?? ''} Class ${cls?.grade ?? ''} · ${data.name}`
}
