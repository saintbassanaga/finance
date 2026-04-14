import { NextRequest, NextResponse } from 'next/server'
import { SESSION_COOKIE } from '@/lib/auth/session'

// Routes publiques — accessibles sans session
const PUBLIC_PATHS = ['/login', '/api/auth/register', '/api/auth/login']

// Routes exclues du proxy (assets, etc.)
export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|manifest.json).*)'],
}

export default function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl

  // Laisser passer les routes publiques
  const isPublic = PUBLIC_PATHS.some(p => pathname.startsWith(p))
  if (isPublic) return NextResponse.next()

  // Vérification optimiste : cookie présent ?
  const sessionCookie = req.cookies.get(SESSION_COOKIE)

  if (!sessionCookie?.value) {
    // Pas de session → login
    const loginUrl = new URL('/login', req.nextUrl)
    // Conserver la destination pour rediriger après login
    if (pathname !== '/' && !pathname.startsWith('/api/')) {
      loginUrl.searchParams.set('next', pathname)
    }
    return NextResponse.redirect(loginUrl)
  }

  // Rediriger de /login vers / si déjà connecté
  if (pathname === '/login') {
    return NextResponse.redirect(new URL('/', req.nextUrl))
  }

  return NextResponse.next()
}
