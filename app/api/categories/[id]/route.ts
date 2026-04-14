import { NextRequest, NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { categories, transactions, budgets } from '@/lib/db/schema'
import { z } from 'zod'

export const dynamic = 'force-dynamic'

const UpdateSchema = z.object({
  name:      z.string().min(1).max(50).optional(),
  icon:      z.string().min(1).optional(),
  color:     z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  sortOrder: z.number().int().optional(),
})

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  try {
    const body   = await request.json()
    const parsed = UpdateSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Données invalides' }, { status: 400 })
    }

    const cat = db.select().from(categories).where(eq(categories.id, id)).get()
    if (!cat) return NextResponse.json({ error: 'Introuvable' }, { status: 404 })

    db.update(categories).set(parsed.data).where(eq(categories.id, id)).run()

    return NextResponse.json({ ...cat, ...parsed.data })
  } catch (err) {
    console.error('[PUT /api/categories/:id]', err)
    return NextResponse.json({ error: 'Erreur de mise à jour' }, { status: 500 })
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  try {
    const cat = db.select().from(categories).where(eq(categories.id, id)).get()
    if (!cat) return NextResponse.json({ error: 'Introuvable' }, { status: 404 })

    // Catégories système non supprimables
    if (cat.isSystem) {
      return NextResponse.json({ error: 'Catégorie système, non supprimable' }, { status: 403 })
    }

    // Vérifier si des transactions existent sur cette catégorie
    const txCount = db
      .select({ id: transactions.id })
      .from(transactions)
      .where(eq(transactions.categoryId, id))
      .all().length

    if (txCount > 0) {
      return NextResponse.json(
        { error: `Impossible : ${txCount} transaction(s) liée(s). Archive plutôt.` },
        { status: 409 }
      )
    }

    // Supprimer les budgets associés puis la catégorie
    db.delete(budgets).where(eq(budgets.categoryId, id)).run()
    db.delete(categories).where(eq(categories.id, id)).run()

    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[DELETE /api/categories/:id]', err)
    return NextResponse.json({ error: 'Erreur de suppression' }, { status: 500 })
  }
}
