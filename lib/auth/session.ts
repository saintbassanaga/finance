import { cookies } from 'next/headers'
import { eq, gt } from 'drizzle-orm'
import { db } from '@/lib/db'
import { sessions, config } from '@/lib/db/schema'
import { hashToken } from './crypto'

export const SESSION_COOKIE = 'budget_session'
export const SESSION_TTL_DAYS = 30

/** Vérifie la session à partir du cookie. Retourne null si invalide. */
export async function getSession() {
  const cookieStore = await cookies()
  const token = cookieStore.get(SESSION_COOKIE)?.value
  if (!token) return null

  const tokenHash = hashToken(token)
  const now = new Date().toISOString()

  const session = db
    .select()
    .from(sessions)
    .where(
      eq(sessions.tokenHash, tokenHash)
    )
    .get()

  if (!session) return null
  if (session.expiresAt < now) {
    // Session expirée — la supprimer
    db.delete(sessions).where(eq(sessions.id, session.id)).run()
    return null
  }

  // Récupérer l'email de l'utilisateur
  const cfg = db
    .select({ email: config.email, setupDone: config.setupDone })
    .from(config)
    .get()

  return { sessionId: session.id, email: cfg?.email, setupDone: cfg?.setupDone }
}

/** Retourne la session ou throw si non authentifié (pour les API routes). */
export async function requireSession() {
  const session = await getSession()
  if (!session) {
    throw new Response(JSON.stringify({ error: 'Non authentifié' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    })
  }
  return session
}
