'use client'

import { useQuery, useMutation } from '@tanstack/react-query'
import { AlertTriangle, LogOut } from 'lucide-react'
import { useRouter } from 'next/navigation'
import type { FinancialHealthReport } from '@/lib/financial-engine/types'
import { HealthScore } from './HealthScore'
import { DailyBudget } from './DailyBudget'
import { BudgetCard } from './BudgetCard'
import { QuickAdd } from './QuickAdd'

export function Dashboard() {
  const router = useRouter()

  const { mutate: logout } = useMutation({
    mutationFn: () => fetch('/api/auth/logout', { method: 'POST' }).then(r => r.json()),
    onSuccess: () => router.push('/login'),
  })

  const { data: report, isLoading, error } = useQuery<FinancialHealthReport>({
    queryKey: ['report'],
    queryFn: () => fetch('/api/reports/current').then(r => r.json()),
    refetchInterval: 60_000, // refetch toutes les minutes
  })

  if (isLoading) {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-zinc-500">
          <div className="w-8 h-8 rounded-full border-2 border-zinc-700 border-t-zinc-400 animate-spin" />
          <span className="text-sm">Calcul en cours...</span>
        </div>
      </div>
    )
  }

  if (error || !report) {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-6">
        <div className="text-center text-zinc-500">
          <div className="text-4xl mb-3">⚠️</div>
          <div className="text-sm">Erreur de chargement</div>
        </div>
      </div>
    )
  }

  const MONTHS = [
    '', 'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
    'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre',
  ]

  return (
    <div className="min-h-screen bg-zinc-950 pb-28">
      {/* Header */}
      <header className="sticky top-0 z-10 bg-zinc-950/90 backdrop-blur-md border-b border-zinc-900 px-5 py-3">
        <div className="max-w-lg mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-sm font-semibold text-zinc-100">Budget</h1>
            <p className="text-xs text-zinc-500">
              {MONTHS[report.month]} {report.year} · J{report.currentDay}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
              <span className="text-xs text-zinc-500">Live</span>
            </div>
            <button
              onClick={() => logout()}
              className="w-7 h-7 rounded-full bg-zinc-900 flex items-center justify-center text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800 transition-colors"
              title="Déconnexion"
            >
              <LogOut size={13} />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-lg mx-auto px-4 pt-4 flex flex-col gap-4">
        {/* Avertissements */}
        {report.warnings.length > 0 && (
          <div className="bg-orange-950/40 border border-orange-500/20 rounded-2xl p-4 flex flex-col gap-2">
            {report.warnings.map((w, i) => (
              <div key={i} className="flex items-start gap-2">
                <AlertTriangle size={14} className="text-orange-400 flex-shrink-0 mt-0.5" />
                <span className="text-xs text-orange-300">{w}</span>
              </div>
            ))}
          </div>
        )}

        {/* Score de santé */}
        <HealthScore
          score={report.healthScore}
          label={report.scoreLabel}
          month={report.month}
          year={report.year}
          daysLeft={report.daysLeft}
          monthProgress={report.monthProgress}
        />

        {/* Reste à vivre */}
        <DailyBudget
          dailyLivingBudget={report.dailyLivingBudget}
          projectedSurplus={report.projectedSurplus}
          totalSpent={report.totalSpent}
          totalEffective={report.totalEffective}
          monthProgress={report.monthProgress}
        />

        {/* Catégories */}
        {report.categories.length > 0 ? (
          <section>
            <h2 className="text-xs font-medium text-zinc-500 uppercase tracking-wider mb-3 px-1">
              Catégories
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {report.categories.map(cat => (
                <BudgetCard key={cat.categoryId} cat={cat} />
              ))}
            </div>
          </section>
        ) : (
          <div className="bg-zinc-900 rounded-2xl p-8 text-center">
            <div className="text-3xl mb-3">🎯</div>
            <p className="text-sm text-zinc-400 mb-1">Aucun budget configuré ce mois</p>
            <p className="text-xs text-zinc-600">Configure tes budgets pour voir les statuts</p>
          </div>
        )}
      </main>

      {/* QuickAdd — toujours visible */}
      <QuickAdd />
    </div>
  )
}
