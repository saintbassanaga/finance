import { NextRequest, NextResponse } from 'next/server'
import { createId } from '@paralleldrive/cuid2'
import { cookies } from 'next/headers'
import { db } from '@/lib/db'
import { config, sessions } from '@/lib/db/schema'
import {
  verifyPassword, generateSessionToken, hashToken, verifyTOTP,
} from '@/lib/auth/crypto'
import { SESSION_COOKIE, SESSION_TTL_DAYS } from '@/lib/auth/session'
import { z } from 'zod'

export const dynamic = 'force-dynamic'

const LoginSchema = z.object({
  email:    z.string().email(),
  password: z.string().min(1),
  totpCode: z.string().optional(),
})

export async function POST(request: NextRequest) {
  try {
    const body   = await request.json()
    const parsed = LoginSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json({ error: 'Données invalides' }, { status: 400 })
    }

    const { email, password, totpCode } = parsed.data

    // Récupérer le compte
    const cfg = db
      .select({
        email:        config.email,
        passwordHash: config.passwordHash,
        totpEnabled:  config.totpEnabled,
        totpSecret:   config.totpSecret,
      })
      .from(config)
      .get()

    // Message générique pour éviter l'énumération
    const INVALID = { error: 'Email ou mot de passe incorrect' }

    if (!cfg?.email || cfg.email.toLowerCase() !== email.toLowerCase()) {
      return NextResponse.json(INVALID, { status: 401 })
    }
    if (!cfg.passwordHash || !verifyPassword(password, cfg.passwordHash)) {
      return NextResponse.json(INVALID, { status: 401 })
    }

    // TOTP si activé
    if (cfg.totpEnabled && cfg.totpSecret) {
      if (!totpCode) {
        return NextResponse.json({ requireTOTP: true }, { status: 200 })
      }
      if (!verifyTOTP(cfg.totpSecret, totpCode)) {
        return NextResponse.json({ error: 'Code 2FA invalide' }, { status: 401 })
      }
    }

    // Créer la session
    const token     = generateSessionToken()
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

    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[POST /api/auth/login]', err)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
