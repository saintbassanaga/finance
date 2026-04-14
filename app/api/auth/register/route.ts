import { NextRequest, NextResponse } from 'next/server'
import { createId } from '@paralleldrive/cuid2'
import { cookies } from 'next/headers'
import { db } from '@/lib/db'
import { config, sessions } from '@/lib/db/schema'
import { hashPassword, generateSessionToken, hashToken } from '@/lib/auth/crypto'
import { SESSION_COOKIE, SESSION_TTL_DAYS } from '@/lib/auth/session'
import { z } from 'zod'

export const dynamic = 'force-dynamic'

const RegisterSchema = z.object({
  email:    z.string().email('Email invalide'),
  password: z.string().min(8, 'Mot de passe : 8 caractères minimum'),
})

export async function POST(request: NextRequest) {
  try {
    const body   = await request.json()
    const parsed = RegisterSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Données invalides', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const { email, password } = parsed.data

    // Vérifier qu'aucun compte n'existe déjà (single-user)
    const cfg = db.select({ email: config.email }).from(config).get()
    if (cfg?.email) {
      return NextResponse.json(
        { error: 'Un compte existe déjà. Connecte-toi.' },
        { status: 409 }
      )
    }

    const passwordHash = hashPassword(password)

    db.update(config)
      .set({ email, passwordHash, updatedAt: new Date().toISOString() })
      .run()

    // Créer une session directement après l'inscription
    const token    = generateSessionToken()
    const tokenHash = hashToken(token)
    const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 86_400_000).toISOString()

    db.insert(sessions).values({
      id:        createId(),
      tokenHash,
      expiresAt,
      createdAt: new Date().toISOString(),
      userAgent: request.headers.get('user-agent') ?? undefined,
    }).run()

    const cookieStore = await cookies()
    cookieStore.set(SESSION_COOKIE, token, {
      httpOnly: true,
      secure:   process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge:   SESSION_TTL_DAYS * 86_400,
      path:     '/',
    })

    return NextResponse.json({ ok: true, email })
  } catch (err) {
    console.error('[POST /api/auth/register]', err)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
