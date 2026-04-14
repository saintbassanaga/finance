import {
  pbkdf2Sync,
  randomBytes,
  timingSafeEqual,
  createHash,
} from 'crypto'

const ITERATIONS = 100_000
const KEY_LEN = 32
const DIGEST = 'sha256'

// ─── Mot de passe ─────────────────────────────────────────────────────────────

/**
 * Hash le mot de passe avec PBKDF2-SHA256 + sel 32 bytes.
 * Format stocké : "pbkdf2:100000:{salt_hex}:{hash_hex}"
 */
export function hashPassword(password: string): string {
  const salt = randomBytes(32)
  const hash = pbkdf2Sync(password, salt, ITERATIONS, KEY_LEN, DIGEST)
  return `pbkdf2:${ITERATIONS}:${salt.toString('hex')}:${hash.toString('hex')}`
}

/**
 * Vérifie le mot de passe en comparaison timing-safe.
 */
export function verifyPassword(password: string, stored: string): boolean {
  try {
    const parts = stored.split(':')
    if (parts[0] !== 'pbkdf2' || parts.length !== 4) return false
    const [, iterStr, saltHex, hashHex] = parts
    const salt = Buffer.from(saltHex, 'hex')
    const expected = Buffer.from(hashHex, 'hex')
    const derived = pbkdf2Sync(password, salt, parseInt(iterStr), KEY_LEN, DIGEST)
    return timingSafeEqual(expected, derived)
  } catch {
    return false
  }
}

// ─── Tokens de session ────────────────────────────────────────────────────────

/**
 * Génère un token de session aléatoire (32 bytes → 64 hex chars).
 */
export function generateSessionToken(): string {
  return randomBytes(32).toString('hex')
}

/**
 * SHA-256 du token pour le stocker en DB.
 * Seul le hash est stocké — si la DB est compromise, les tokens restent inutilisables.
 */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

// ─── TOTP (RFC 6238) ──────────────────────────────────────────────────────────

import { createHmac } from 'crypto'

const B32_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

/** Génère un secret TOTP aléatoire encodé en base32. */
export function generateTOTPSecret(): string {
  const bytes = randomBytes(20)
  let result = ''
  let buffer = 0, bitsLeft = 0
  for (const byte of bytes) {
    buffer = (buffer << 8) | byte
    bitsLeft += 8
    while (bitsLeft >= 5) {
      result += B32_CHARS[(buffer >> (bitsLeft - 5)) & 31]
      bitsLeft -= 5
    }
  }
  if (bitsLeft > 0) result += B32_CHARS[(buffer << (5 - bitsLeft)) & 31]
  return result
}

/** Décode une chaîne base32 en Buffer. */
function b32decode(s: string): Buffer {
  const str = s.toUpperCase().replace(/=+$/, '')
  let bits = 0, value = 0
  const out: number[] = []
  for (const c of str) {
    const idx = B32_CHARS.indexOf(c)
    if (idx === -1) continue
    value = (value << 5) | idx
    bits += 5
    if (bits >= 8) {
      out.push((value >> (bits - 8)) & 0xff)
      bits -= 8
    }
  }
  return Buffer.from(out)
}

/** Génère le code TOTP pour la fenêtre donnée (0 = maintenant). */
function totpCode(secret: string, window = 0): string {
  const key = b32decode(secret)
  const counter = Math.floor(Date.now() / 30_000) + window
  const buf = Buffer.alloc(8)
  // Écriture big-endian du counter 64 bits
  const high = Math.floor(counter / 0x100000000)
  const low  = counter >>> 0
  buf.writeUInt32BE(high, 0)
  buf.writeUInt32BE(low, 4)

  const hmac = createHmac('sha1', key).update(buf).digest()
  const offset = hmac[19] & 0xf
  const code = ((hmac[offset] & 0x7f) << 24) |
               ((hmac[offset + 1] & 0xff) << 16) |
               ((hmac[offset + 2] & 0xff) << 8) |
               (hmac[offset + 3] & 0xff)
  return String(code % 1_000_000).padStart(6, '0')
}

/** Vérifie un code TOTP avec une fenêtre ±1 step (tolérance de 30s). */
export function verifyTOTP(secret: string, code: string): boolean {
  if (!/^\d{6}$/.test(code)) return false
  for (const w of [-1, 0, 1]) {
    if (totpCode(secret, w) === code) return true
  }
  return false
}

/** URI otpauth:// pour le QR code. */
export function totpURI(secret: string, email: string, issuer = 'Budget Anti-Dérive'): string {
  return `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(email)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`
}
