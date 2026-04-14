'use client'

import type { ScoreLabel } from '@/lib/financial-engine/types'

const LABEL_CONFIG: Record<ScoreLabel, { color: string; emoji: string }> = {
  EXCELLENT: { color: 'text-green-400',  emoji: '🟢' },
  BON:       { color: 'text-blue-400',   emoji: '🔵' },
  TENDU:     { color: 'text-yellow-400', emoji: '🟡' },
  CRITIQUE:  { color: 'text-orange-400', emoji: '🟠' },
  DÉSASTRE:  { color: 'text-red-400',    emoji: '🔴' },
}

interface Props {
  score: number
  label: ScoreLabel
  month: number
  year: number
  daysLeft: number
  monthProgress: number
}

const MONTHS = [
  '', 'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
  'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre',
]

export function HealthScore({ score, label, month, year, daysLeft, monthProgress }: Props) {
  const cfg = LABEL_CONFIG[label]
  const circumference = 2 * Math.PI * 40  // r=40
  const offset = circumference * (1 - score / 100)

  // Couleur de l'arc selon le score
  const arcColor =
    score >= 85 ? '#22c55e' :
    score >= 70 ? '#3b82f6' :
    score >= 50 ? '#eab308' :
    score >= 30 ? '#f97316' :
    '#ef4444'

  return (
    <div className="bg-zinc-900 rounded-2xl p-5 flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-xs text-zinc-500 uppercase tracking-wider font-medium">
            Santé financière
          </div>
          <div className="text-sm text-zinc-400 mt-0.5">
            {MONTHS[month]} {year} · {daysLeft}j restants
          </div>
        </div>
        <div className="text-right">
          <div className="text-xs text-zinc-500">Avancement</div>
          <div className="text-sm font-medium text-zinc-300">
            {Math.round(monthProgress * 100)}% du mois
          </div>
        </div>
      </div>

      <div className="flex items-center gap-5">
        {/* Arc de score */}
        <div className="relative flex-shrink-0">
          <svg width="96" height="96" viewBox="0 0 96 96">
            {/* Track */}
            <circle
              cx="48" cy="48" r="40"
              fill="none"
              stroke="#27272a"
              strokeWidth="8"
            />
            {/* Score arc */}
            <circle
              cx="48" cy="48" r="40"
              fill="none"
              stroke={arcColor}
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={offset}
              transform="rotate(-90 48 48)"
              style={{ transition: 'stroke-dashoffset 0.8s ease' }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-2xl font-bold text-zinc-100 tabular-nums leading-none">
              {Math.round(score)}
            </span>
            <span className="text-[10px] text-zinc-500 leading-none mt-0.5">/ 100</span>
          </div>
        </div>

        {/* Label + progression mois */}
        <div className="flex-1 flex flex-col gap-3">
          <div>
            <span className={`text-xl font-bold ${cfg.color}`}>{cfg.emoji} {label}</span>
          </div>

          {/* Barre de progression du mois */}
          <div>
            <div className="flex justify-between text-[10px] text-zinc-500 mb-1">
              <span>1er</span>
              <span>Aujourd&apos;hui</span>
              <span>Fin</span>
            </div>
            <div className="relative h-1.5 bg-zinc-800 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full bg-zinc-600 transition-all duration-500"
                style={{ width: `${monthProgress * 100}%` }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
