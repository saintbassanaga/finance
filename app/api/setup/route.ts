import { NextRequest, NextResponse } from 'next/server'
import { eq, and } from 'drizzle-orm'
import { createId } from '@paralleldrive/cuid2'
import { db } from '@/lib/db'
import { categories, config, budgets, incomes, incomeSources } from '@/lib/db/schema'
import { SetupSchema } from '@/lib/validation/schemas'

export const dynamic = 'force-dynamic'

const DEFAULT_CATEGORIES = [
  { name: 'Alimentation',         slug: 'alimentation', icon: 'shopping-cart',   color: '#22c55e', sortOrder: 1 },
  { name: 'Transport',            slug: 'transport',    icon: 'car',              color: '#3b82f6', sortOrder: 2 },
  { name: 'Logement',             slug: 'logement',     icon: 'home',             color: '#8b5cf6', sortOrder: 3 },
  { name: 'Téléphone & Internet', slug: 'telecom',      icon: 'smartphone',       color: '#06b6d4', sortOrder: 4 },
  { name: 'Santé',                slug: 'sante',        icon: 'heart-pulse',      color: '#f43f5e', sortOrder: 5 },
  { name: 'Loisirs',              slug: 'loisirs',      icon: 'film',             color: '#f97316', sortOrder: 6 },
  { name: 'Vêtements',            slug: 'vetements',    icon: 'shirt',            color: '#ec4899', sortOrder: 7 },
  { name: 'Éducation',            slug: 'education',    icon: 'book-open',        color: '#f59e0b', sortOrder: 8 },
  { name: 'Épargne',              slug: 'epargne',      icon: 'piggy-bank',       color: '#14b8a6', sortOrder: 9 },
  { name: 'Autre',                slug: 'autre',        icon: 'more-horizontal',  color: '#71717a', sortOrder: 10 },
]

export async function GET() {
  try {
    const cfg     = db
      .select({
        setupDone:          config.setupDone,
        income:             config.income,
        email:              config.email,
        savingsGoalMonthly: config.savingsGoalMonthly,
        savingsGoalTotal:   config.savingsGoalTotal,
        savingsGoalLabel:   config.savingsGoalLabel,
      })
      .from(config)
      .get()
    const cats    = db.select().from(categories).all()
    const sources = db.select().from(incomeSources).all()
    return NextResponse.json({
      setupDone: cfg?.setupDone ?? false,
      income: cfg?.income ?? 0,
      email: cfg?.email ?? null,
      savingsGoalMonthly: cfg?.savingsGoalMonthly ?? 0,
      savingsGoalTotal:   cfg?.savingsGoalTotal ?? 0,
      savingsGoalLabel:   cfg?.savingsGoalLabel ?? null,
      categories: cats,
      incomeSources: sources,
    })
  } catch (err) {
    console.error('[GET /api/setup]', err)
    return NextResponse.json({ error: 'Erreur' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const body   = await request.json()
    const parsed = SetupSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Données invalides', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const { incomeSources: sources, savingsGoal, budgets: budgetInputs } = parsed.data
    const now   = new Date()
    const month = now.getMonth() + 1
    const year  = now.getFullYear()

    // ── 1. Seed des catégories par défaut ─────────────────────────────────────
    const existingCats = db.select().from(categories).all()
    if (existingCats.length === 0) {
      for (const cat of DEFAULT_CATEGORIES) {
        db.insert(categories).values({ id: createId(), ...cat, isSystem: false }).run()
      }
    }

    const allCats = db.select().from(categories).all()
    const catById = new Map(allCats.map(c => [c.id, c]))
    const catBySlug = new Map(allCats.map(c => [c.slug, c]))

    // ── 2. Sources de revenus ─────────────────────────────────────────────────
    // Supprimer les anciennes sources et recréer
    db.delete(incomeSources).run()

    let totalMonthlyIncome = 0

    for (const src of sources) {
      const id = createId()
      db.insert(incomeSources).values({
        id,
        label: src.label,
        amount: src.amount,
        frequency: src.frequency,
        isActive: true,
        createdAt: now.toISOString(),
      }).run()

      // Convertir en équivalent mensuel pour le calcul global
      const monthlyEquivalent =
        src.frequency === 'monthly'    ? src.amount :
        src.frequency === 'quarterly'  ? src.amount / 3 :
        src.frequency === 'annual'     ? src.amount / 12 :
        src.amount  // one_time → compté en entier ce mois

      totalMonthlyIncome += monthlyEquivalent

      // Créer l'occurrence income du mois courant
      db.insert(incomes).values({
        id: createId(),
        sourceId: id,
        amount: monthlyEquivalent,
        label: src.label,
        month,
        year,
        date: now.toISOString(),
      }).run()
    }

    // ── 3. Mise à jour config ──────────────────────────────────────────────────
    db.update(config)
      .set({
        income: totalMonthlyIncome,
        setupDone: true,
        savingsGoalMonthly: savingsGoal.monthly,
        savingsGoalTotal:   savingsGoal.total ?? 0,
        savingsGoalLabel:   savingsGoal.label ?? null,
        updatedAt: now.toISOString(),
      })
      .run()

    // ── 4. Budgets du mois courant ─────────────────────────────────────────────
    for (const b of budgetInputs) {
      if (b.allocated <= 0) continue

      // Résoudre l'ID de catégorie (peut être l'ID réel ou le slug)
      const cat = catById.get(b.categoryId) ?? catBySlug.get(b.categoryId)
      if (!cat) continue

      const existing = db
        .select()
        .from(budgets)
        .where(
          and(
            eq(budgets.categoryId, cat.id),
            eq(budgets.month, month),
            eq(budgets.year, year)
          )
        )
        .get()

      if (existing) {
        db.update(budgets).set({ allocated: b.allocated }).where(eq(budgets.id, existing.id)).run()
      } else {
        db.insert(budgets).values({
          id: createId(),
          categoryId: cat.id,
          month,
          year,
          allocated: b.allocated,
          rolloverEnabled: false,
          rolloverAmount: 0,
        }).run()
      }
    }

    return NextResponse.json({
      ok: true,
      totalMonthlyIncome,
      categoriesCount: allCats.length,
    })
  } catch (err) {
    console.error('[POST /api/setup]', err)
    return NextResponse.json({ error: 'Erreur de setup' }, { status: 500 })
  }
}
