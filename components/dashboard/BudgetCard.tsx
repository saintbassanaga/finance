'use client'

import {
  ShoppingCart, Car, Home, Smartphone, HeartPulse,
  Film, Shirt, BookOpen, PiggyBank, MoreHorizontal,
  TrendingUp, TrendingDown, Minus,
} from 'lucide-react'
import type { CategoryBurn, CategoryStatus } from '@/lib/financial-engine/types'
import { fmtXAF, fmtNum } from '@/lib/financial-engine/format'

// ─── Map icônes ───────────────────────────────────────────────────────────────

const ICONS: Record<string, React.ComponentType<{ size?: number; className?: string }>> = {
  'shopping-cart':  ShoppingCart,
  'car':            Car,
  'home':           Home,
  'smartphone':     Smartphone,
  'heart-pulse':    HeartPulse,
  'film':           Film,
  'shirt':          Shirt,
  'book-open':      BookOpen,
  'piggy-bank':     PiggyBank,
  'more-horizontal': MoreHorizontal,
}

// ─── Config par statut ────────────────────────────────────────────────────────

const STATUS_CONFIG: Record<CategoryStatus, {
  label: string
  barColor: string
  badgeBg: string
  badgeText: string
  glow: string
}> = {
  SAVE:    { label: 'SAVE',    barColor: '#22c55e', badgeBg: 'bg-green-500/15',  badgeText: 'text-green-400',  glow: '' },
  GOOD:    { label: 'GOOD',    barColor: '#3b82f6', badgeBg: 'bg-blue-500/15',   badgeText: 'text-blue-400',   glow: '' },
  WATCH:   { label: 'WATCH',   barColor: '#eab308', badgeBg: 'bg-yellow-500/15', badgeText: 'text-yellow-400', glow: '' },
  REDZONE: { label: 'REDZONE', barColor: '#f97316', badgeBg: 'bg-orange-500/15', badgeText: 'text-orange-400', glow: 'ring-1 ring-orange-500/30' },
  BLOWN:   { label: 'BLOWN',   barColor: '#ef4444', badgeBg: 'bg-red-500/15',    badgeText: 'text-red-400',    glow: 'ring-1 ring-red-500/40' },
}

interface Props {
  cat: CategoryBurn
}

export function BudgetCard({ cat }: Props) {
  const cfg = STATUS_CONFIG[cat.status]
  const Icon = ICONS[cat.icon ?? ''] ?? MoreHorizontal

  // Pourcentage d'utilisation, clamped à 100% visuellement
  const barPct = Math.min(100, cat.burnRate * 100)

  // Indicateur de drift
  const DriftIcon =
    cat.drift > 0.05 ? TrendingUp :
    cat.drift < -0.05 ? TrendingDown :
    Minus

  return (
    <div
      className={`
        relative rounded-2xl bg-zinc-900 p-4 flex flex-col gap-3
        transition-all duration-200 hover:bg-zinc-800/80 cursor-default
        ${cfg.glow}
      `}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0"
            style={{ backgroundColor: `${cat.color ?? '#71717a'}22` }}
          >
            <Icon size={16} style={{ color: cat.color ?? '#71717a' }} />
          </div>
          <span className="text-sm font-medium text-zinc-200 truncate">{cat.name}</span>
        </div>

        <span
          className={`
            text-[10px] font-bold px-2 py-0.5 rounded-full flex-shrink-0
            ${cfg.badgeBg} ${cfg.badgeText}
          `}
        >
          {cfg.label}
        </span>
      </div>

      {/* Barre de progression */}
      <div className="relative h-1.5 bg-zinc-800 rounded-full overflow-hidden">
        <div
          className="absolute inset-y-0 left-0 rounded-full transition-all duration-500"
          style={{
            width: `${barPct}%`,
            backgroundColor: cfg.barColor,
            boxShadow: cat.status !== 'GOOD' && cat.status !== 'SAVE'
              ? `0 0 8px ${cfg.barColor}66`
              : undefined,
          }}
        />
        {/* Marqueur de cadence attendue */}
        <div
          className="absolute inset-y-0 w-px bg-zinc-600"
          style={{ left: `${cat.expectedBurn * 100}%` }}
        />
      </div>

      {/* Montants */}
      <div className="flex items-end justify-between">
        <div>
          <div className="flex items-baseline gap-1">
            <span className="text-lg font-bold text-zinc-100 tabular-nums">
              {fmtNum(cat.spent)}
            </span>
            <span className="text-xs text-zinc-500">/ {fmtNum(cat.effectiveBudget)} XAF</span>
          </div>
          <div className="text-xs text-zinc-500 mt-0.5">
            {cat.remaining >= 0
              ? <span className="text-zinc-400">{fmtXAF(cat.remaining)} restants</span>
              : <span className="text-red-400">Dépassé de {fmtXAF(-cat.remaining)}</span>
            }
          </div>
        </div>

        <div className="text-right">
          <div className="flex items-center gap-1 justify-end">
            <DriftIcon
              size={12}
              className={
                cat.drift > 0.05 ? 'text-orange-400' :
                cat.drift < -0.05 ? 'text-green-400' :
                'text-zinc-500'
              }
            />
            <span className="text-xs text-zinc-500 tabular-nums">
              {fmtXAF(cat.dailyAllowance)}/j
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
