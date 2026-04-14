import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { cookies } from 'next/headers'
import { db } from '@/lib/db'
import { sessions } from '@/lib/db/schema'
import { SESSION_COOKIE } from '@/lib/auth/session'
import { hashToken } from '@/lib/auth/crypto'

export const dynamic = 'force-dynamic'

export async function POST() {
  try {
    const cookieStore = await cookies()
    const token = cookieStore.get(SESSION_COOKIE)?.value

    if (token) {
      const tokenHash = hashToken(token)
      db.delete(sessions).where(eq(sessions.tokenHash, tokenHash)).run()
    }

    cookieStore.delete(SESSION_COOKIE)

    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[POST /api/auth/logout]', err)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
