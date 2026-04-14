import { NextRequest, NextResponse } from 'next/server'
import { eq, and, gte, lt, desc } from 'drizzle-orm'
import { createId } from '@paralleldrive/cuid2'
import { db } from '@/lib/db'
import { transactions } from '@/lib/db/schema'
import { CreateTransactionSchema } from '@/lib/validation/schemas'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const url = request.nextUrl
  const month = url.searchParams.get('month')
  const year  = url.searchParams.get('year')

  try {
    let query = db
      .select()
      .from(transactions)
      .orderBy(desc(transactions.date))

    if (month && year) {
      const m = parseInt(month)
      const y = parseInt(year)
      const start = `${y}-${String(m).padStart(2, '0')}-01T00:00:00.000Z`
      const last  = new Date(y, m, 0).getDate()
      const end   = `${y}-${String(m).padStart(2, '0')}-${last}T23:59:59.999Z`
      query = db
        .select()
        .from(transactions)
        .where(
          and(
            eq(transactions.isVoid, false),
            gte(transactions.date, start),
            lt(transactions.date, end)
          )
        )
        .orderBy(desc(transactions.date)) as typeof query
    }

    const rows = query.all()
    return NextResponse.json(rows)
  } catch (err) {
    console.error('[GET /api/transactions]', err)
    return NextResponse.json({ error: 'Erreur de lecture' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const parsed = CreateTransactionSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Données invalides', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const { categoryId, amount, type, label, note, date } = parsed.data

    const tx = {
      id: createId(),
      categoryId,
      amount,
      type,
      label,
      note: note ?? null,
      date: date ?? new Date().toISOString(),
      isVoid: false,
      voidedAt: null,
      voidReason: null,
      linkedTransactionId: null,
      createdAt: new Date().toISOString(),
    }

    db.insert(transactions).values(tx).run()

    return NextResponse.json(tx, { status: 201 })
  } catch (err) {
    console.error('[POST /api/transactions]', err)
    return NextResponse.json({ error: 'Erreur de création' }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  const url  = request.nextUrl
  const id   = url.searchParams.get('id')
  const reason = url.searchParams.get('reason') ?? 'Supprimé par l\'utilisateur'

  if (!id) {
    return NextResponse.json({ error: 'id requis' }, { status: 400 })
  }

  try {
    db.update(transactions)
      .set({ isVoid: true, voidedAt: new Date().toISOString(), voidReason: reason })
      .where(eq(transactions.id, id))
      .run()

    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[DELETE /api/transactions]', err)
    return NextResponse.json({ error: 'Erreur de suppression' }, { status: 500 })
  }
}
