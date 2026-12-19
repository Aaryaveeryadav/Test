import { Suspense } from 'react'
import { cookies } from 'next/headers'
import { requireProfile } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase/admin'
import { AppNav } from '@/components/nav'
import { TopBar } from '@/components/top-bar'
import { getStudentContext } from '@/lib/data'
import { signOutAction } from '@/actions/auth-actions'
import { ROLE_LABEL } from '@/lib/types'
import { LANG_COOKIE, resolveLang } from '@/lib/i18n'
import { HelpAgent } from '@/components/help-agent'

/** Demo-seeded school (code DEMO100 or a name containing "Demo") — shows a small demo-data chip in the nav. */
function isDemoSchoolRow(code: string | null, name: string | null | undefined): boolean {
  if (code && code.toUpperCase() === 'DEMO100') return true
  return Boolean(name && /demo/i.test(name))
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireProfile()
  const lang = resolveLang((await cookies()).get(LANG_COOKIE)?.value)

  let schoolName: string | null = null
  let isDemoSchool = false
  let studentCtx: Awaited<ReturnType<typeof getStudentContext>> = null

  if (profile.role === 'student') {
    // Student context already carries the school name; only fall back to a
    // direct lookup when the student has no active enrollment.
    studentCtx = await getStudentContext(profile)
    if (studentCtx?.schoolName) {
      schoolName = studentCtx.schoolName
      isDemoSchool = isDemoSchoolRow(studentCtx.schoolCode, studentCtx.schoolName)
    } else if (profile.school_id) {
      const admin = createAdminClient()
      const { data: school } = await admin
        .from('schools')
        .select('name, status, code')
        .eq('id', profile.school_id)
        .maybeSingle()
      schoolName = school ? `${school.name}${school.status === 'suspended' ? ' (suspended)' : ''}` : null
      isDemoSchool = isDemoSchoolRow(school?.code ?? null, school?.name ?? null)
    }
  } else if (profile.school_id) {
    const admin = createAdminClient()
    const { data: school } = await admin
      .from('schools')
      .select('name, status, code')
      .eq('id', profile.school_id)
      .maybeSingle()
    schoolName = school ? `${school.name}${school.status === 'suspended' ? ' (suspended)' : ''}` : null
    isDemoSchool = isDemoSchoolRow(school?.code ?? null, school?.name ?? null)
  }

  const cookieStore = await cookies()
  const a11yLarge = cookieStore.get('sahayak-a11y-large')?.value === '1'
  const a11yDyslexia = cookieStore.get('sahayak-a11y-dyslexia')?.value === '1'

  return (
    <div className="min-h-dvh">
      <AppNav
        role={profile.role}
        fullName={profile.full_name}
        roleLabel={ROLE_LABEL[profile.role]}
        schoolName={schoolName}
        isDemoSchool={isDemoSchool}
        signOut={signOutAction}
        subjectCount={studentCtx?.subjects.length ?? null}
        lang={lang}
        largeText={a11yLarge}
        dyslexia={a11yDyslexia}
      />
      <main id="main" className="lg:pl-60">
        <Suspense>
          <TopBar
            role={profile.role}
            fullName={profile.full_name}
            roleLabel={ROLE_LABEL[profile.role]}
            signOut={signOutAction}
            boardName={studentCtx?.boardName ?? null}
            grade={studentCtx?.grade ?? null}
            subjects={studentCtx ? studentCtx.subjects.map((s) => ({ id: s.id, name: s.name })) : null}
            lang={lang}
          />
        </Suspense>
        <div className="mx-auto max-w-6xl p-4 pb-20 sm:p-6 sm:pb-16">{children}</div>
      </main>
      {profile.role === 'student' ? <HelpAgent /> : null}
    </div>
  )
}
