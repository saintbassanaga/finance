'use client'

import { Wallet, TrendingUp, TrendingDown } from 'lucide-react'
import { fmtXAF } from '@/lib/financial-engine/format'

interface Props {
  dailyLivingBudget: number
  projectedSurplus:  number
  totalSpent:        number
  totalEffective:    number
  monthProgress:     number
}

export function DailyBudget({
  dailyLivingBudget,
  projectedSurplus,
  totalSpent,
  totalEffective,
  monthProgress,
}: Props) {
  const isNegative = dailyLivingBudget < 0
  const surplusPositive = projectedSurplus >= 0

  return (
    <div
      className={`
        rounded-2xl p-5 flex flex-col gap-3
        ${isNegative
          ? 'bg-red-950/40 ring-1 ring-red-500/30'
          : 'bg-zinc-900'}
      `}
    >
      {/* Header */}
      <div className="flex items-center gap-2">
        <div className={`
          w-8 h-8 rounded-xl flex items-center justify-center
          ${isNegative ? 'bg-red-500/20' : 'bg-blue-500/10'}
        `}>
          <Wallet size={16} className={isNegative ? 'text-red-400' : 'text-blue-400'} />
        </div>
        <span className="text-xs font-medium text-zinc-400 uppercase tracking-wider">
          Reste à vivre
        </span>
      </div>

      {/* Montant principal */}
      <div>
        <div className={`
          text-4xl font-bold tabular-nums tracking-tight
          ${isNegative ? 'text-red-400' : 'text-zinc-50'}
        `}>
          {isNegative ? '-' : ''}{fmtXAF(Math.abs(dailyLivingBudget))}
        </div>
        <div className="text-sm text-zinc-500 mt-1">par jour</div>
      </div>

      {/* Séparateur */}
      <div className="h-px bg-zinc-800" />

      {/* Projection fin de mois */}
      <div className="flex items-center justify-between">
        <div>
          <div className="text-xs text-zinc-500">Projection fin de mois</div>
          <div className="flex items-center gap-1 mt-0.5">
            {surplusPositive
              ? <TrendingDown size={12} className="text-green-400" />
              : <TrendingUp   size={12} className="text-orange-400" />
            }
            <span className={`text-sm font-semibold ${surplusPositive ? 'text-green-400' : 'text-orange-400'}`}>
              {surplusPositive ? '+' : ''}{fmtXAF(projectedSurplus)}
            </span>
          </div>
          {monthProgress <= 0.1 && (
            <div className="text-[10px] text-zinc-600 mt-0.5">données insuffisantes</div>
          )}
        </div>

        <div className="text-right">
          <div className="text-xs text-zinc-500">Dépensé ce mois</div>
          <div className="text-sm font-semibold text-zinc-300 tabular-nums">
            {fmtXAF(totalSpent)}
          </div>
          <div className="text-[10px] text-zinc-600">
            / {fmtXAF(totalEffective)}
          </div>
        </div>
      </div>
    </div>
  )
}
