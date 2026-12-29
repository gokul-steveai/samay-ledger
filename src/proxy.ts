import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

const AUTH_COOKIE_NAME = 'chrono_session'
const PUBLIC_PATHS = ['/login', '/signup', '/verify-email', '/invite']

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some(
    (publicPath) => pathname === publicPath || pathname.startsWith(`${publicPath}/`),
  )
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  const hasSessionCookie = Boolean(request.cookies.get(AUTH_COOKIE_NAME)?.value)

  if (isPublicPath(pathname)) {
    return NextResponse.next()
  }

  if (!hasSessionCookie) {
    const loginUrl = new URL('/login', request.url)
    const nextPath = `${pathname}${search}`
    if (nextPath && nextPath !== '/') {
      loginUrl.searchParams.set('next', nextPath)
    }
    return NextResponse.redirect(loginUrl)
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|favicon\\.svg|manifest\\.webmanifest|.*\\.(?:png|jpg|jpeg|svg|webp|ico|css|js)$).*)',
  ],
}
