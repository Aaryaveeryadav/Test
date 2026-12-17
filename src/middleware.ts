import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

const PUBLIC_PATHS = ['/', '/login', '/signup', '/suspended', '/privacy', '/verify-email', '/api/school-classes', '/api/keepalive']
const ROLE_AREA: Record<string, string> = {
  master_admin: '/master',
  school_admin: '/admin',
  teacher: '/teacher',
  student: '/student'
}

/**
 * Bound a middleware auth/DB round trip so a slow or paused Supabase degrades
 * gracefully instead of hanging the middleware (which 504s the whole site).
 */
function withTimeout<T>(promise: PromiseLike<T>, timeoutMs = 4000): Promise<T | null> {
  return Promise.race([
    Promise.resolve(promise),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs))
  ])
}

export async function middleware(request: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  // App not configured yet (no env vars): let pages through; they show a setup notice.
  if (!supabaseUrl || !supabaseAnonKey) return NextResponse.next()

  const { pathname } = request.nextUrl

  // Fast path: no session cookie at all → the request cannot be signed in, so
  // skip BOTH auth round trips (getUser + profile). Public paths pass through;
  // everything else goes straight to /login.
  const hasSessionCookie = request.cookies
    .getAll()
    .some((c) => c.name.startsWith('sb-') && c.name.includes('auth-token'))
  if (!hasSessionCookie) {
    if (PUBLIC_PATHS.includes(pathname)) return NextResponse.next()
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.searchParams.set('next', pathname)
    return NextResponse.redirect(url)
  }

  let response = NextResponse.next({ request })
  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
        response = NextResponse.next({ request })
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
      }
    }
  })

  // NOTE: getUser() (not getSession()) — validates the JWT with the server.
  const auth = await withTimeout(supabase.auth.getUser())

  // Auth check timed out (Supabase slow or paused). With a session cookie let
  // the request through — server pages do their own authorization and will
  // surface a clear error instead of trapping the user in a redirect loop.
  // Without a cookie the user cannot be signed in anyway; send them to login.
  if (!auth) {
    if (hasSessionCookie) return response
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.searchParams.set('next', pathname)
    return NextResponse.redirect(url)
  }

  const user = auth.data?.user ?? null
  const { error: userError } = auth

  if (userError) return response

  // Email verification gate: a signed-in account whose email is not yet
  // confirmed may only visit the verification page. (Supabase also blocks
  // sign-in for unconfirmed users; this backstops config drift.)
  if (user && !user.email_confirmed_at && pathname !== '/verify-email') {
    const url = request.nextUrl.clone()
    url.pathname = '/verify-email'
    return NextResponse.redirect(url)
  }

  if (!user) {
    if (PUBLIC_PATHS.includes(pathname)) return response
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.searchParams.set('next', pathname)
    return NextResponse.redirect(url)
  }

  // Role, account status and school status always come from trusted server records.
  const profileRes = await withTimeout(
    supabase
      .from('profiles')
      .select('role, status, school_id, schools(status)')
      .eq('id', user.id)
      .maybeSingle()
  )

  // Profile lookup timed out — degraded mode, page-level checks apply.
  if (!profileRes || profileRes.error) return response

  const { data: profile } = profileRes

  if (!profile) {
    // Auth user without an approved profile — reject and sign out.
    try {
      await supabase.auth.signOut()
    } catch {
      /* ignore */
    }
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.searchParams.set('error', 'no_profile')
    return NextResponse.redirect(url)
  }

  const schoolStatus = (profile.schools as { status?: string } | null)?.status
  if (profile.status !== 'active' || schoolStatus === 'suspended') {
    if (pathname !== '/suspended') {
      const url = request.nextUrl.clone()
      url.pathname = '/suspended'
      return NextResponse.redirect(url)
    }
    return response
  }

  const area = ROLE_AREA[profile.role]
  // Area guards: /student, /teacher, /admin, /master and the tutor API.
  const restricted =
    (pathname.startsWith('/student') || pathname.startsWith('/teacher') ||
      pathname.startsWith('/admin') || pathname.startsWith('/master')) ||
    (pathname.startsWith('/api/tutor') && profile.role !== 'student')

  if (restricted && !pathname.startsWith(area)) {
    const url = request.nextUrl.clone()
    url.pathname = area
    return NextResponse.redirect(url)
  }

  return response
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt)$).*)'
  ]
}
