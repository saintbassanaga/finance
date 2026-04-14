'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Eye, EyeOff, Loader2, ShieldCheck, LogIn, UserPlus } from 'lucide-react'

type Mode = 'login' | 'register' | 'totp'

export default function LoginPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const nextPath = searchParams.get('next') ?? '/'

  const [mode, setMode]       = useState<Mode>('login')
  const [email, setEmail]     = useState('')
  const [password, setPassword] = useState('')
  const [totp, setTotp]       = useState('')
  const [showPwd, setShowPwd] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError]     = useState('')
  const [hasAccount, setHasAccount] = useState<boolean | null>(null)

  const emailRef   = useRef<HTMLInputElement>(null)
  const totpRef    = useRef<HTMLInputElement>(null)

  // Détecter si un compte existe déjà
  useEffect(() => {
    fetch('/api/setup')
      .then(r => r.json())
      .then(d => {
        // Si pas d'email configuré → inscription nécessaire
        setHasAccount(!!d.email)
        setMode(d.email ? 'login' : 'register')
      })
      .catch(() => setHasAccount(false))
  }, [])

  useEffect(() => {
    emailRef.current?.focus()
  }, [mode, hasAccount])

  useEffect(() => {
    if (mode === 'totp') totpRef.current?.focus()
  }, [mode])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      if (mode === 'register') {
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        })
        const data = await res.json()

        if (!res.ok) {
          setError(data.error ?? 'Erreur lors de la création du compte')
          return
        }
        router.push(nextPath)
        return
      }

      if (mode === 'totp') {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password, totpCode: totp }),
        })
        const data = await res.json()

        if (!res.ok) {
          setError(data.error ?? 'Code invalide')
          return
        }
        router.push(nextPath)
        return
      }

      // Mode login
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      const data = await res.json()

      if (data.requireTOTP) {
        setMode('totp')
        return
      }

      if (!res.ok) {
        setError(data.error ?? 'Identifiants incorrects')
        return
      }

      router.push(nextPath)
    } finally {
      setLoading(false)
    }
  }

  if (hasAccount === null) {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center">
        <div className="w-6 h-6 rounded-full border-2 border-zinc-700 border-t-zinc-400 animate-spin" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-zinc-950 flex flex-col items-center justify-center px-5">
      <div className="w-full max-w-sm flex flex-col gap-8">

        {/* Logo / titre */}
        <div className="text-center">
          <div className="text-4xl mb-3">🎯</div>
          <h1 className="text-xl font-bold text-zinc-100">Budget Anti-Dérive</h1>
          <p className="text-sm text-zinc-500 mt-1">
            {mode === 'register'
              ? 'Crée ton compte pour commencer'
              : mode === 'totp'
              ? 'Vérifie ton identité'
              : 'Connecte-toi à ton espace'}
          </p>
        </div>

        {/* Formulaire */}
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">

          {/* Mode TOTP */}
          {mode === 'totp' ? (
            <div className="flex flex-col gap-3">
              <div className="bg-blue-950/40 border border-blue-500/20 rounded-2xl p-4 flex items-start gap-3">
                <ShieldCheck size={18} className="text-blue-400 flex-shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-medium text-blue-300">Authentification 2FA</div>
                  <div className="text-xs text-zinc-500 mt-0.5">
                    Ouvre ton application d'authentification et entre le code à 6 chiffres.
                  </div>
                </div>
              </div>

              {/* Champ TOTP — grand et centré */}
              <div className="relative">
                <input
                  ref={totpRef}
                  type="text"
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  placeholder="000000"
                  value={totp}
                  onChange={e => setTotp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-2xl px-6 py-5 text-4xl font-bold tabular-nums text-center tracking-widest text-zinc-100 placeholder:text-zinc-700 focus:outline-none focus:border-zinc-600"
                />
              </div>

              <button
                type="button"
                onClick={() => { setMode('login'); setTotp('') }}
                className="text-sm text-zinc-500 hover:text-zinc-300 text-center"
              >
                ← Retour
              </button>
            </div>

          ) : (
            <>
              {/* Email */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-zinc-400">Email</label>
                <input
                  ref={emailRef}
                  type="email"
                  autoComplete={mode === 'register' ? 'email' : 'email'}
                  placeholder="ton@email.com"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-zinc-600 transition-colors"
                  required
                />
              </div>

              {/* Mot de passe */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-zinc-400">Mot de passe</label>
                <div className="relative">
                  <input
                    type={showPwd ? 'text' : 'password'}
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    placeholder={mode === 'register' ? '8 caractères minimum' : '••••••••'}
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 pr-12 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-zinc-600 transition-colors"
                    required
                    minLength={mode === 'register' ? 8 : 1}
                  />
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setShowPwd(v => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 p-1"
                  >
                    {showPwd ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>
            </>
          )}

          {/* Erreur */}
          {error && (
            <div className="bg-red-950/40 border border-red-500/20 rounded-xl px-4 py-3 text-xs text-red-400">
              {error}
            </div>
          )}

          {/* Bouton principal */}
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-zinc-100 hover:bg-white disabled:bg-zinc-800 disabled:text-zinc-600 text-zinc-950 font-semibold py-4 rounded-2xl flex items-center justify-center gap-2 transition-all mt-1"
          >
            {loading ? (
              <><Loader2 size={16} className="animate-spin" /> Connexion...</>
            ) : mode === 'register' ? (
              <><UserPlus size={16} /> Créer mon compte</>
            ) : mode === 'totp' ? (
              <><ShieldCheck size={16} /> Vérifier</>
            ) : (
              <><LogIn size={16} /> Se connecter</>
            )}
          </button>
        </form>

        {/* Switch mode login/register */}
        {mode !== 'totp' && hasAccount !== null && (
          <div className="text-center">
            {mode === 'login' && !hasAccount ? null : (
              <p className="text-sm text-zinc-600">
                {mode === 'login' ? (
                  <>Pas encore de compte ?{' '}
                    <button
                      onClick={() => { setMode('register'); setError('') }}
                      className="text-zinc-400 hover:text-zinc-200 underline-offset-2 hover:underline"
                    >
                      Créer un compte
                    </button>
                  </>
                ) : (
                  <>Déjà un compte ?{' '}
                    <button
                      onClick={() => { setMode('login'); setError('') }}
                      className="text-zinc-400 hover:text-zinc-200 underline-offset-2 hover:underline"
                    >
                      Se connecter
                    </button>
                  </>
                )}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
