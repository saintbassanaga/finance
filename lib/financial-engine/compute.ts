import { eq, and, gte, lt } from 'drizzle-orm'
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'
import * as schema from '../db/schema'
import type { CategoryBurn, CategoryStatus, FinancialHealthReport, ScoreLabel } from './types'
import { fmtXAF } from './format'

type DB = BetterSQLite3Database<typeof schema>

// ─── Utilitaires date ─────────────────────────────────────────────────────────

function toUserDate(date: Date, timezone: string) {
  const fmt = new Intl.DateTimeFormat('fr-FR', {
    timeZone: timezone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  })
  const parts = fmt.formatToParts(date)
  const get = (t: string) => parseInt(parts.find(p => p.type === t)?.value ?? '0')
  const day = get('day')
  const month = get('month')
  const year = get('year')
  const daysInMonth = new Date(year, month, 0).getDate()
  return { day, month, year, daysInMonth }
}

function startOfMonth(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}-01T00:00:00.000Z`
}

function endOfMonth(year: number, month: number): string {
  const last = new Date(year, month, 0).getDate()
  return `${year}-${String(month).padStart(2, '0')}-${last}T23:59:59.999Z`
}

// ─── Moteur principal ─────────────────────────────────────────────────────────

export function computeHealthReport(db: DB): FinancialHealthReport {
  const cfg = db.select().from(schema.config).get()
  const timezone = cfg?.timezone ?? 'Africa/Douala'
  const totalIncomeCfg = cfg?.income ?? 0

  const { month, year, day, daysInMonth } = toUserDate(new Date(), timezone)
  const daysLeft = Math.max(1, daysInMonth - day + 1)
  // Le 1er matin = 0% du mois consommé
  const monthProgress = (day - 1) / daysInMonth

  // Fetch parallèle (synchrone avec better-sqlite3)
  const budgetRows = db
    .select()
    .from(schema.budgets)
    .innerJoin(schema.categories, eq(schema.budgets.categoryId, schema.categories.id))
    .where(and(eq(schema.budgets.month, month), eq(schema.budgets.year, year)))
    .all()

  const txRows = db
    .select({
      categoryId: schema.transactions.categoryId,
      amount: schema.transactions.amount,
      type: schema.transactions.type,
    })
    .from(schema.transactions)
    .where(
      and(
        eq(schema.transactions.isVoid, false),
        gte(schema.transactions.date, startOfMonth(year, month)),
        lt(schema.transactions.date, endOfMonth(year, month))
      )
    )
    .all()

  const incomeRows = db
    .select()
    .from(schema.incomes)
    .where(and(eq(schema.incomes.month, month), eq(schema.incomes.year, year)))
    .all()

  // ── Agrégation ────────────────────────────────────────────────────────────
  const spentMap = new Map<string, number>()
  let unbudgetedSpend = 0
  const budgetedIds = new Set(budgetRows.map(b => b.budgets.categoryId))

  for (const tx of txRows) {
    if (tx.type === 'EXPENSE') {
      spentMap.set(tx.categoryId, (spentMap.get(tx.categoryId) ?? 0) + tx.amount)
      if (!budgetedIds.has(tx.categoryId)) {
        unbudgetedSpend += tx.amount
      }
    }
  }

  const totalIncome =
    incomeRows.reduce((s, i) => s + i.amount, 0) || totalIncomeCfg

  let totalAllocated = 0
  let totalEffective = 0
  let totalSpent = 0

  // ── Calcul par catégorie ──────────────────────────────────────────────────
  const categoryBurns: CategoryBurn[] = budgetRows.map(({ budgets: b, categories: cat }) => {
    const rollover = b.rolloverEnabled ? (b.rolloverAmount ?? 0) : 0
    const effectiveBudget = b.allocated + rollover
    const spent = spentMap.get(b.categoryId) ?? 0
    const remaining = effectiveBudget - spent
    const burnRate = effectiveBudget > 0 ? spent / effectiveBudget : 0
    const drift = burnRate - monthProgress

    const projectedEOM = monthProgress > 0.05 ? spent / monthProgress : spent
    const projectedSurplus = effectiveBudget - projectedEOM
    const dailyAllowance = daysLeft > 0 ? remaining / daysLeft : 0

    let status: CategoryStatus
    if (burnRate >= 1.0) {
      status = 'BLOWN'
    } else if (projectedEOM > effectiveBudget * 1.05) {
      status = 'REDZONE'
    } else if (drift > 0.20) {
      status = 'WATCH'
    } else if (drift < -0.10) {
      status = 'SAVE'
    } else {
      status = 'GOOD'
    }

    totalAllocated += b.allocated
    totalEffective += effectiveBudget
    totalSpent += spent

    return {
      categoryId: b.categoryId,
      name: cat.name,
      icon: cat.icon,
      color: cat.color,
      allocated: b.allocated,
      rollover,
      effectiveBudget,
      spent,
      remaining,
      burnRate,
      expectedBurn: monthProgress,
      drift,
      projectedEOM,
      projectedSurplus,
      dailyAllowance,
      status,
    }
  })

  // Trier : BLOWN → REDZONE → WATCH → GOOD → SAVE
  const ORDER: Record<CategoryStatus, number> = {
    BLOWN: 0, REDZONE: 1, WATCH: 2, GOOD: 3, SAVE: 4,
  }
  categoryBurns.sort((a, b) => ORDER[a.status] - ORDER[b.status])

  totalSpent += unbudgetedSpend
  const totalRemaining = totalEffective - totalSpent
  const dailyLivingBudget = daysLeft > 0 ? totalRemaining / daysLeft : 0
  const projectedMonthEnd =
    monthProgress > 0.05 ? totalSpent / monthProgress : totalSpent
  const projectedSurplus = totalIncome - projectedMonthEnd
  const savingsRate =
    totalIncome > 0 ? (totalIncome - totalSpent) / totalIncome : 0

  const healthScore = computeScore(categoryBurns, {
    monthProgress,
    totalEffective,
    totalSpent,
    savingsRate,
  })

  const scoreLabel: ScoreLabel =
    healthScore >= 85 ? 'EXCELLENT' :
    healthScore >= 70 ? 'BON' :
    healthScore >= 50 ? 'TENDU' :
    healthScore >= 30 ? 'CRITIQUE' : 'DÉSASTRE'

  const warnings: string[] = []
  if (totalAllocated > totalIncome * 1.05 && totalIncome > 0) {
    warnings.push(
      `Budgets planifiés (${fmtXAF(totalAllocated)}) dépassent le revenu déclaré (${fmtXAF(totalIncome)})`
    )
  }
  if (dailyLivingBudget < 0) {
    warnings.push(`Reste à vivre négatif : ${fmtXAF(dailyLivingBudget)}/jour`)
  }
  if (unbudgetedSpend > 0) {
    warnings.push(`${fmtXAF(unbudgetedSpend)} dépensés hors catégories budgétées`)
  }

  return {
    generatedAt: new Date().toISOString(),
    month,
    year,
    timezone,
    daysInMonth,
    currentDay: day,
    daysLeft,
    monthProgress,
    totalIncome,
    totalAllocated,
    totalEffective,
    totalSpent,
    totalRemaining,
    unbudgetedSpend,
    savingsRate,
    dailyLivingBudget,
    projectedMonthEnd,
    projectedSurplus,
    healthScore,
    scoreLabel,
    categories: categoryBurns,
    warnings,
  }
}

function computeScore(
  cats: CategoryBurn[],
  ctx: {
    monthProgress: number
    totalEffective: number
    totalSpent: number
    savingsRate: number
  }
): number {
  let score = 100

  for (const cat of cats) {
    if (cat.status === 'BLOWN') score -= 20
    else if (cat.status === 'REDZONE') score -= 12
    else if (cat.drift > 0.20) score -= 6
    else if (cat.drift > 0.10) score -= 2
    else if (cat.status === 'SAVE') score += 2
  }

  if (ctx.savingsRate < 0) score -= 15
  else if (ctx.savingsRate < 0.05) score -= 5

  const globalBurnRate =
    ctx.totalEffective > 0 ? ctx.totalSpent / ctx.totalEffective : 0
  if (globalBurnRate > ctx.monthProgress + 0.25) score -= 10

  return Math.max(0, Math.min(100, score))
}
