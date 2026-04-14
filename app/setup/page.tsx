'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import {
  ChevronRight, ChevronLeft, Check, Loader2, Plus, Trash2,
  Wallet, PiggyBank, Target, LayoutDashboard, Info,
} from 'lucide-react'
import {
  ShoppingCart, Car, Home, Smartphone, HeartPulse,
  Film, Shirt, BookOpen, MoreHorizontal,
} from 'lucide-react'
import { fmtXAF, fmtNum } from '@/lib/financial-engine/format'

// ─── Icônes ───────────────────────────────────────────────────────────────────

const ICONS: Record<string, React.ComponentType<{ size?: number; style?: React.CSSProperties; className?: string }>> = {
  'shopping-cart':   ShoppingCart,
  'car':             Car,
  'home':            Home,
  'smartphone':      Smartphone,
  'heart-pulse':     HeartPulse,
  'film':            Film,
  'shirt':           Shirt,
  'book-open':       BookOpen,
  'piggy-bank':      PiggyBank,
  'more-horizontal': MoreHorizontal,
}

// ─── Types locaux ─────────────────────────────────────────────────────────────

interface IncomeSource {
  id: string
  label: string
  amount: string
  frequency: 'monthly' | 'quarterly' | 'annual' | 'one_time'
}

interface SavingsGoal {
  monthly: string
  total: string
  label: string
}

interface CategoryRow {
  id: string
  name: string
  icon: string | null
  color: string | null
  slug: string
}

const FREQUENCY_LABELS: Record<string, string> = {
  monthly:   'Mensuel',
  quarterly: 'Trimestriel',
  annual:    'Annuel',
  one_time:  'Ponctuel',
}

// Montant mensuel équivalent selon la fréquence
function toMonthly(amount: number, freq: string): number {
  if (freq === 'quarterly') return amount / 3
  if (freq === 'annual')    return amount / 12
  return amount
}

// Suggestions de budget en % du revenu mensuel
const BUDGET_SUGGESTIONS: Record<string, number> = {
  alimentation: 0.25,
  transport:    0.12,
  logement:     0.30,
  telecom:      0.05,
  sante:        0.05,
  loisirs:      0.06,
  vetements:    0.04,
  education:    0.05,
  epargne:      0.00,  // contrôlé par l'objectif d'épargne
  autre:        0.03,
}

const DEFAULT_CATEGORIES: CategoryRow[] = [
  { id: 'alimentation', slug: 'alimentation', name: 'Alimentation',         icon: 'shopping-cart',  color: '#22c55e' },
  { id: 'transport',    slug: 'transport',    name: 'Transport',            icon: 'car',             color: '#3b82f6' },
  { id: 'logement',     slug: 'logement',     name: 'Logement',             icon: 'home',            color: '#8b5cf6' },
  { id: 'telecom',      slug: 'telecom',      name: 'Téléphone & Internet', icon: 'smartphone',      color: '#06b6d4' },
  { id: 'sante',        slug: 'sante',        name: 'Santé',                icon: 'heart-pulse',     color: '#f43f5e' },
  { id: 'loisirs',      slug: 'loisirs',      name: 'Loisirs',              icon: 'film',            color: '#f97316' },
  { id: 'vetements',    slug: 'vetements',    name: 'Vêtements',            icon: 'shirt',           color: '#ec4899' },
  { id: 'education',    slug: 'education',    name: 'Éducation',            icon: 'book-open',       color: '#f59e0b' },
  { id: 'epargne',      slug: 'epargne',      name: 'Épargne',              icon: 'piggy-bank',      color: '#14b8a6' },
  { id: 'autre',        slug: 'autre',        name: 'Autre',                icon: 'more-horizontal', color: '#71717a' },
]

// ─── Étapes ───────────────────────────────────────────────────────────────────

const STEPS = [
  { id: 'welcome',  label: 'Bienvenue',  icon: LayoutDashboard },
  { id: 'income',   label: 'Revenus',    icon: Wallet },
  { id: 'savings',  label: 'Épargne',    icon: PiggyBank },
  { id: 'budget',   label: 'Budget',     icon: Target },
  { id: 'summary',  label: 'Résumé',     icon: Check },
]

// ─── Composant principal ──────────────────────────────────────────────────────

export default function SetupPage() {
  const router = useRouter()
  const [step, setStep]       = useState(0)
  const [submitting, setSubmitting] = useState(false)

  const [sources, setSources] = useState<IncomeSource[]>([
    { id: '1', label: 'Salaire', amount: '', frequency: 'monthly' },
  ])

  const [savings, setSavings] = useState<SavingsGoal>({
    monthly: '',
    total: '',
    label: '',
  })

  const [categories]    = useState<CategoryRow[]>(DEFAULT_CATEGORIES)
  const [budgets, setBudgets] = useState<Record<string, string>>({})

  // Vérifier si déjà setup
  useEffect(() => {
    fetch('/api/setup').then(r => r.json()).then(data => {
      if (data.setupDone) router.replace('/')
    })
  }, [router])

  // ── Calculs revenus ──────────────────────────────────────────────────────────

  const totalMonthlyIncome = sources.reduce((sum, s) => {
    const amt = parseFloat(s.amount) || 0
    return sum + toMonthly(amt, s.frequency)
  }, 0)

  // Quand le revenu change, suggérer les budgets automatiquement
  const suggestBudgets = useCallback(() => {
    const savingsMonthly = parseFloat(savings.monthly) || 0
    const net = totalMonthlyIncome - savingsMonthly

    const suggested: Record<string, string> = {}
    for (const cat of categories) {
      if (cat.slug === 'epargne') {
        suggested[cat.id] = savingsMonthly > 0 ? String(Math.round(savingsMonthly)) : ''
        continue
      }
      const pct = BUDGET_SUGGESTIONS[cat.slug] ?? 0
      suggested[cat.id] = pct > 0 ? String(Math.round(net * pct)) : ''
    }
    setBudgets(suggested)
  }, [totalMonthlyIncome, savings.monthly, categories])

  // ── Totaux budget ─────────────────────────────────────────────────────────

  const totalBudgeted = Object.values(budgets).reduce(
    (s, v) => s + (parseFloat(v) || 0), 0
  )
  const unallocated = totalMonthlyIncome - totalBudgeted

  // ── Soumission ────────────────────────────────────────────────────────────

  const handleSubmit = async () => {
    setSubmitting(true)
    try {
      const payload = {
        incomeSources: sources
          .filter(s => parseFloat(s.amount) > 0 && s.label.trim())
          .map(s => ({
            label:     s.label.trim(),
            amount:    parseFloat(s.amount),
            frequency: s.frequency,
          })),
        savingsGoal: {
          monthly: parseFloat(savings.monthly) || 0,
          total:   parseFloat(savings.total)   || 0,
          label:   savings.label.trim() || null,
        },
        budgets: Object.entries(budgets)
          .map(([categoryId, v]) => ({
            categoryId,
            allocated: parseFloat(v) || 0,
          }))
          .filter(b => b.allocated > 0),
      }

      const res = await fetch('/api/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (res.ok) {
        router.push('/')
      }
    } finally {
      setSubmitting(false)
    }
  }

  // ── Validations par étape ─────────────────────────────────────────────────

  const canNext = [
    true,  // welcome — toujours ok
    sources.some(s => parseFloat(s.amount) > 0 && s.label.trim()),  // income
    true,  // savings — optionnel
    totalBudgeted > 0,  // budget
    true,  // summary
  ]

  const goNext = () => {
    if (step === 2) suggestBudgets()  // Avant le budget, appliquer les suggestions
    if (step < STEPS.length - 1) setStep(s => s + 1)
  }

  // ─── Render ──────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-zinc-950 flex flex-col">
      {/* Progress dots */}
      <div className="flex items-center justify-center gap-2 pt-6 pb-4">
        {STEPS.map((s, i) => (
          <div
            key={s.id}
            className={`
              rounded-full transition-all duration-300
              ${i === step ? 'w-6 h-2 bg-zinc-100' : i < step ? 'w-2 h-2 bg-zinc-500' : 'w-2 h-2 bg-zinc-800'}
            `}
          />
        ))}
      </div>

      <div className="flex-1 flex flex-col max-w-lg mx-auto w-full px-5 pb-8 gap-6">

        {/* ── ÉTAPE 0 : Bienvenue ─────────────────────────────────────────── */}
        {step === 0 && (
          <div className="flex flex-col gap-6 flex-1 justify-center">
            <div>
              <div className="text-5xl mb-4">🎯</div>
              <h1 className="text-2xl font-bold text-zinc-100 mb-2">Anti-dérive budgétaire</h1>
              <p className="text-zinc-400 text-sm leading-relaxed">
                Un cockpit financier qui recalcule tout en temps réel. Saisis chaque
                dépense en moins de 5 secondes et vois instantanément où tu en es.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              {[
                { emoji: '⚡', label: 'Saisie ultra-rapide — moins de 5 secondes' },
                { emoji: '🎨', label: 'Statut visuel SAVE / GOOD / WATCH / BLOWN' },
                { emoji: '📊', label: 'Reste à vivre journalier en temps réel' },
                { emoji: '📈', label: 'Projection de fin de mois instantanée' },
                { emoji: '🏦', label: 'Suivi de tes objectifs d\'épargne' },
              ].map(({ emoji, label }) => (
                <div key={label} className="flex items-center gap-3 bg-zinc-900 rounded-xl px-4 py-3">
                  <span className="text-lg">{emoji}</span>
                  <span className="text-sm text-zinc-300">{label}</span>
                </div>
              ))}
            </div>

            <p className="text-xs text-zinc-600 text-center">Configuration rapide · 3 minutes</p>
          </div>
        )}

        {/* ── ÉTAPE 1 : Revenus ────────────────────────────────────────────── */}
        {step === 1 && (
          <div className="flex flex-col gap-5 flex-1">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <Wallet size={16} className="text-zinc-500" />
                <p className="text-xs text-zinc-500 uppercase tracking-wider">Revenus</p>
              </div>
              <h2 className="text-xl font-bold text-zinc-100">D'où vient ton argent ?</h2>
              <p className="text-sm text-zinc-500 mt-1">
                Toutes tes sources : salaire, freelance, loyer perçu, bourse…
              </p>
            </div>

            {/* Liste des sources */}
            <div className="flex flex-col gap-3">
              {sources.map((src, idx) => (
                <div key={src.id} className="bg-zinc-900 rounded-2xl p-4 flex flex-col gap-3">
                  {/* Header source */}
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-zinc-400">
                      Source {idx + 1}
                    </span>
                    {sources.length > 1 && (
                      <button
                        onClick={() => setSources(sources.filter(s => s.id !== src.id))}
                        className="w-6 h-6 rounded-full bg-zinc-800 flex items-center justify-center text-zinc-500 hover:text-red-400 transition-colors"
                      >
                        <Trash2 size={11} />
                      </button>
                    )}
                  </div>

                  {/* Label */}
                  <input
                    type="text"
                    placeholder="Ex : Salaire principal, Freelance..."
                    value={src.label}
                    onChange={e => setSources(sources.map(s =>
                      s.id === src.id ? { ...s, label: e.target.value } : s
                    ))}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-xl px-4 py-2.5 text-sm text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500"
                  />

                  <div className="flex gap-2">
                    {/* Montant */}
                    <div className="relative flex-1">
                      <input
                        type="number"
                        inputMode="numeric"
                        placeholder="0"
                        value={src.amount}
                        onChange={e => setSources(sources.map(s =>
                          s.id === src.id ? { ...s, amount: e.target.value } : s
                        ))}
                        className="w-full bg-zinc-800 border border-zinc-700 rounded-xl px-4 py-2.5 text-sm text-right tabular-nums text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500"
                      />
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-zinc-600">XAF</span>
                    </div>

                    {/* Fréquence */}
                    <select
                      value={src.frequency}
                      onChange={e => setSources(sources.map(s =>
                        s.id === src.id ? { ...s, frequency: e.target.value as IncomeSource['frequency'] } : s
                      ))}
                      className="bg-zinc-800 border border-zinc-700 rounded-xl px-3 py-2.5 text-xs text-zinc-300 focus:outline-none focus:border-zinc-500"
                    >
                      {Object.entries(FREQUENCY_LABELS).map(([val, lbl]) => (
                        <option key={val} value={val}>{lbl}</option>
                      ))}
                    </select>
                  </div>

                  {/* Équivalent mensuel si pas mensuel */}
                  {src.frequency !== 'monthly' && parseFloat(src.amount) > 0 && (
                    <div className="flex items-center gap-1.5 text-xs text-zinc-600">
                      <Info size={11} />
                      <span>≈ {fmtXAF(toMonthly(parseFloat(src.amount), src.frequency))} / mois</span>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Ajouter une source */}
            <button
              onClick={() => setSources([...sources, {
                id: Date.now().toString(),
                label: '',
                amount: '',
                frequency: 'monthly',
              }])}
              className="flex items-center justify-center gap-2 py-3 rounded-xl border border-dashed border-zinc-800 text-sm text-zinc-500 hover:border-zinc-600 hover:text-zinc-300 transition-all"
            >
              <Plus size={14} /> Ajouter une source de revenu
            </button>

            {/* Total */}
            {totalMonthlyIncome > 0 && (
              <div className="bg-zinc-900 rounded-xl px-4 py-3 flex justify-between items-center">
                <span className="text-xs text-zinc-500">Revenu mensuel total</span>
                <span className="text-base font-bold text-zinc-100 tabular-nums">
                  {fmtXAF(totalMonthlyIncome)}
                </span>
              </div>
            )}
          </div>
        )}

        {/* ── ÉTAPE 2 : Épargne ────────────────────────────────────────────── */}
        {step === 2 && (
          <div className="flex flex-col gap-5 flex-1">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <PiggyBank size={16} className="text-zinc-500" />
                <p className="text-xs text-zinc-500 uppercase tracking-wider">Épargne</p>
              </div>
              <h2 className="text-xl font-bold text-zinc-100">Quel est ton objectif ?</h2>
              <p className="text-sm text-zinc-500 mt-1">
                Facultatif — mais mettre de côté chaque mois, c'est ce qui change tout.
              </p>
            </div>

            {/* Combien mettre de côté par mois */}
            <div className="bg-zinc-900 rounded-2xl p-4 flex flex-col gap-3">
              <label className="text-xs font-medium text-zinc-400">
                Mise de côté mensuelle
              </label>
              <div className="relative">
                <input
                  type="number"
                  inputMode="numeric"
                  placeholder="0"
                  value={savings.monthly}
                  onChange={e => setSavings({ ...savings, monthly: e.target.value })}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-xl px-4 py-3 text-2xl font-bold tabular-nums text-right text-zinc-100 placeholder:text-zinc-700 focus:outline-none focus:border-zinc-500"
                />
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm text-zinc-600">XAF / mois</span>
              </div>

              {/* Suggestion pourcentage */}
              {totalMonthlyIncome > 0 && (
                <div className="flex gap-2">
                  {[10, 15, 20, 25].map(pct => (
                    <button
                      key={pct}
                      onClick={() => setSavings({
                        ...savings,
                        monthly: String(Math.round(totalMonthlyIncome * pct / 100)),
                      })}
                      className={`
                        flex-1 py-1.5 rounded-lg text-xs transition-all
                        ${savings.monthly === String(Math.round(totalMonthlyIncome * pct / 100))
                          ? 'bg-teal-600/30 text-teal-400 border border-teal-500/30'
                          : 'bg-zinc-800 text-zinc-500 hover:text-zinc-300'}
                      `}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Objectif total — projet */}
            <div className="bg-zinc-900 rounded-2xl p-4 flex flex-col gap-3">
              <label className="text-xs font-medium text-zinc-400">
                Objectif total <span className="text-zinc-600 font-normal">(facultatif)</span>
              </label>

              <input
                type="text"
                placeholder="Pour quoi ? Ex : Voiture, Urgences, Voyage..."
                value={savings.label}
                onChange={e => setSavings({ ...savings, label: e.target.value })}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-xl px-4 py-2.5 text-sm text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500"
              />

              <div className="relative">
                <input
                  type="number"
                  inputMode="numeric"
                  placeholder="0"
                  value={savings.total}
                  onChange={e => setSavings({ ...savings, total: e.target.value })}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-xl px-4 py-2.5 text-sm tabular-nums text-right text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500"
                />
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xs text-zinc-600">XAF total</span>
              </div>

              {/* Projection atteinte de l'objectif */}
              {parseFloat(savings.monthly) > 0 && parseFloat(savings.total) > 0 && (
                <div className="bg-teal-950/40 border border-teal-500/20 rounded-xl px-4 py-3">
                  <div className="text-xs text-zinc-400">
                    À ce rythme, tu atteins ton objectif en{' '}
                    <span className="text-teal-400 font-semibold">
                      {Math.ceil(parseFloat(savings.total) / parseFloat(savings.monthly))} mois
                    </span>
                  </div>
                </div>
              )}
            </div>

            <p className="text-xs text-zinc-600 text-center">
              Tu peux modifier ça à tout moment depuis les paramètres
            </p>
          </div>
        )}

        {/* ── ÉTAPE 3 : Budget ─────────────────────────────────────────────── */}
        {step === 3 && (
          <div className="flex flex-col gap-4 flex-1">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <Target size={16} className="text-zinc-500" />
                <p className="text-xs text-zinc-500 uppercase tracking-wider">Budget</p>
              </div>
              <h2 className="text-xl font-bold text-zinc-100">Alloue par catégorie</h2>
              <p className="text-sm text-zinc-500 mt-1">
                Les montants sont pré-suggérés selon ton revenu. Ajuste selon ta réalité.
              </p>
            </div>

            {/* Barre d'allocation */}
            <div className={`
              rounded-xl px-4 py-3 flex items-center justify-between
              ${Math.abs(unallocated) < 1000
                ? 'bg-blue-950/40 border border-blue-500/20'
                : unallocated >= 0
                  ? 'bg-green-950/40 border border-green-500/20'
                  : 'bg-red-950/40 border border-red-500/20'}
            `}>
              <div>
                <div className="text-xs text-zinc-500">Non alloué</div>
                <div className={`text-sm font-bold tabular-nums ${unallocated >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                  {unallocated >= 0 ? '+' : ''}{fmtXAF(unallocated)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs text-zinc-500">Revenu mensuel</div>
                <div className="text-sm font-semibold text-zinc-300 tabular-nums">
                  {fmtXAF(totalMonthlyIncome)}
                </div>
              </div>
            </div>

            {/* Catégories */}
            <div className="flex flex-col gap-2 overflow-y-auto">
              {categories.map(cat => {
                const Icon = ICONS[cat.icon ?? ''] ?? MoreHorizontal
                const val = budgets[cat.id] ?? ''
                const num = parseFloat(val) || 0
                const pct = totalMonthlyIncome > 0 ? num / totalMonthlyIncome : 0
                const isEpargne = cat.slug === 'epargne'

                return (
                  <div
                    key={cat.id}
                    className={`
                      rounded-xl p-3 flex items-center gap-3
                      ${isEpargne ? 'bg-teal-950/30 border border-teal-500/20' : 'bg-zinc-900'}
                    `}
                  >
                    {/* Icône */}
                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
                      style={{ backgroundColor: `${cat.color}22` }}
                    >
                      <Icon size={18} style={{ color: cat.color ?? '#71717a' }} />
                    </div>

                    {/* Nom + barre */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-medium text-zinc-300 truncate">{cat.name}</span>
                        {pct > 0 && (
                          <span className="text-[10px] text-zinc-600 ml-2 tabular-nums">{Math.round(pct * 100)}%</span>
                        )}
                      </div>
                      <div className="h-0.5 bg-zinc-800 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${Math.min(100, pct * 100)}%`,
                            backgroundColor: cat.color ?? '#71717a',
                          }}
                        />
                      </div>
                    </div>

                    {/* Saisie montant */}
                    <div className="relative flex-shrink-0 w-28">
                      <input
                        type="number"
                        inputMode="numeric"
                        value={val}
                        onChange={e => setBudgets(prev => ({ ...prev, [cat.id]: e.target.value }))}
                        placeholder="0"
                        className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-2 py-1.5 text-xs tabular-nums text-right text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500"
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* ── ÉTAPE 4 : Résumé ─────────────────────────────────────────────── */}
        {step === 4 && (
          <div className="flex flex-col gap-5 flex-1">
            <div>
              <div className="text-3xl mb-2">🎯</div>
              <h2 className="text-xl font-bold text-zinc-100">Tout est prêt</h2>
              <p className="text-sm text-zinc-500 mt-1">Vérifie avant de lancer le cockpit.</p>
            </div>

            {/* Revenus */}
            <div className="bg-zinc-900 rounded-2xl p-4 flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <Wallet size={14} className="text-zinc-500" />
                <span className="text-xs font-medium text-zinc-400 uppercase tracking-wider">Revenus</span>
              </div>
              {sources.filter(s => parseFloat(s.amount) > 0).map(src => (
                <div key={src.id} className="flex justify-between items-center">
                  <div>
                    <div className="text-sm text-zinc-200">{src.label}</div>
                    <div className="text-xs text-zinc-600">{FREQUENCY_LABELS[src.frequency]}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-semibold text-zinc-100 tabular-nums">
                      {fmtXAF(parseFloat(src.amount))}
                    </div>
                    {src.frequency !== 'monthly' && (
                      <div className="text-[10px] text-zinc-600">
                        ≈ {fmtXAF(toMonthly(parseFloat(src.amount), src.frequency))}/mois
                      </div>
                    )}
                  </div>
                </div>
              ))}
              <div className="h-px bg-zinc-800" />
              <div className="flex justify-between">
                <span className="text-xs text-zinc-500">Total mensuel</span>
                <span className="text-sm font-bold text-zinc-100 tabular-nums">{fmtXAF(totalMonthlyIncome)}</span>
              </div>
            </div>

            {/* Épargne */}
            {parseFloat(savings.monthly) > 0 && (
              <div className="bg-teal-950/30 border border-teal-500/20 rounded-2xl p-4 flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <PiggyBank size={14} className="text-teal-500" />
                  <span className="text-xs font-medium text-teal-400 uppercase tracking-wider">Épargne</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm text-zinc-300">
                    {savings.label || 'Mise de côté mensuelle'}
                  </span>
                  <span className="text-sm font-bold text-teal-400 tabular-nums">
                    {fmtXAF(parseFloat(savings.monthly))}/mois
                  </span>
                </div>
                {parseFloat(savings.total) > 0 && (
                  <div className="text-xs text-zinc-500">
                    Objectif : {fmtXAF(parseFloat(savings.total))} · atteint en{' '}
                    {Math.ceil(parseFloat(savings.total) / parseFloat(savings.monthly))} mois
                  </div>
                )}
              </div>
            )}

            {/* Budget */}
            <div className="bg-zinc-900 rounded-2xl p-4 flex flex-col gap-2">
              <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-2">
                  <Target size={14} className="text-zinc-500" />
                  <span className="text-xs font-medium text-zinc-400 uppercase tracking-wider">Budget</span>
                </div>
                <span className="text-xs text-zinc-500">{fmtXAF(totalBudgeted)} alloués</span>
              </div>

              {categories
                .filter(cat => parseFloat(budgets[cat.id] ?? '0') > 0)
                .map(cat => {
                  const Icon = ICONS[cat.icon ?? ''] ?? MoreHorizontal
                  const val  = parseFloat(budgets[cat.id] ?? '0')
                  return (
                    <div key={cat.id} className="flex items-center gap-2">
                      <Icon size={12} style={{ color: cat.color ?? '#71717a' }} />
                      <span className="text-xs text-zinc-400 flex-1">{cat.name}</span>
                      <span className="text-xs font-medium text-zinc-200 tabular-nums">
                        {fmtNum(val)} XAF
                      </span>
                    </div>
                  )
                })}

              <div className="h-px bg-zinc-800 my-1" />
              <div className="flex justify-between">
                <span className="text-xs text-zinc-500">Non alloué</span>
                <span className={`text-xs font-semibold tabular-nums ${unallocated >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                  {unallocated >= 0 ? '+' : ''}{fmtXAF(unallocated)}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* ── Navigation ───────────────────────────────────────────────────── */}
        <div className="flex gap-3 pt-2">
          {step > 0 && (
            <button
              onClick={() => setStep(s => s - 1)}
              className="flex items-center gap-1 px-5 py-3.5 text-sm text-zinc-500 hover:text-zinc-300 transition-colors"
            >
              <ChevronLeft size={16} /> Retour
            </button>
          )}

          {step < STEPS.length - 1 ? (
            <button
              onClick={goNext}
              disabled={!canNext[step]}
              className="flex-1 bg-zinc-100 hover:bg-white disabled:bg-zinc-800 disabled:text-zinc-600 text-zinc-950 font-semibold py-4 rounded-2xl flex items-center justify-center gap-2 transition-all"
            >
              Continuer <ChevronRight size={16} />
            </button>
          ) : (
            <button
              onClick={handleSubmit}
              disabled={submitting}
              className="flex-1 bg-zinc-100 hover:bg-white disabled:bg-zinc-800 disabled:text-zinc-600 text-zinc-950 font-semibold py-4 rounded-2xl flex items-center justify-center gap-2 transition-all"
            >
              {submitting ? (
                <><Loader2 size={16} className="animate-spin" /> Création en cours...</>
              ) : (
                <><Check size={16} /> Lancer le cockpit !</>
              )}
            </button>
          )}
        </div>

      </div>
    </div>
  )
}
