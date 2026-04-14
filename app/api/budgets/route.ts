import { NextRequest, NextResponse } from 'next/server'
import { eq, and } from 'drizzle-orm'
import { createId } from '@paralleldrive/cuid2'
import { db } from '@/lib/db'
import { budgets } from '@/lib/db/schema'
import { CreateBudgetSchema } from '@/lib/validation/schemas'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const url   = request.nextUrl
  const month = parseInt(url.searchParams.get('month') ?? '0')
  const year  = parseInt(url.searchParams.get('year') ?? '0')

  try {
    const rows = month && year
      ? db.select().from(budgets)
          .where(and(eq(budgets.month, month), eq(budgets.year, year)))
          .all()
      : db.select().from(budgets).all()

    return NextResponse.json(rows)
  } catch (err) {
    console.error('[GET /api/budgets]', err)
    return NextResponse.json({ error: 'Erreur de lecture' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const body   = await request.json()
    const parsed = CreateBudgetSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Données invalides', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const { categoryId, month, year, allocated } = parsed.data

    // Upsert : si budget existe pour ce mois, on met à jour
    const existing = db
      .select()
      .from(budgets)
      .where(
        and(
          eq(budgets.categoryId, categoryId),
          eq(budgets.month, month),
          eq(budgets.year, year)
        )
      )
      .get()

    if (existing) {
      db.update(budgets)
        .set({ allocated })
        .where(eq(budgets.id, existing.id))
        .run()
      return NextResponse.json({ ...existing, allocated })
    }

    const budget = {
      id: createId(),
      categoryId,
      month,
      year,
      allocated,
      rolloverEnabled: false,
      rolloverAmount: 0,
    }

    db.insert(budgets).values(budget).run()
    return NextResponse.json(budget, { status: 201 })
  } catch (err) {
    console.error('[POST /api/budgets]', err)
    return NextResponse.json({ error: 'Erreur de création' }, { status: 500 })
  }
}
