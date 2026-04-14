import { NextRequest, NextResponse } from 'next/server'
import { asc } from 'drizzle-orm'
import { createId } from '@paralleldrive/cuid2'
import { db } from '@/lib/db'
import { categories } from '@/lib/db/schema'
import { z } from 'zod'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const rows = db.select().from(categories).orderBy(asc(categories.sortOrder)).all()
    return NextResponse.json(rows)
  } catch (err) {
    console.error('[GET /api/categories]', err)
    return NextResponse.json({ error: 'Erreur de lecture' }, { status: 500 })
  }
}

const CreateCategorySchema = z.object({
  name:      z.string().min(1).max(50),
  icon:      z.string().min(1),
  color:     z.string().regex(/^#[0-9a-fA-F]{6}$/),
  sortOrder: z.number().int().optional(),
})

export async function POST(request: NextRequest) {
  try {
    const body   = await request.json()
    const parsed = CreateCategorySchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Données invalides', details: parsed.error.flatten() }, { status: 400 })
    }

    const { name, icon, color, sortOrder } = parsed.data

    // Slug unique depuis le nom
    const base = name.toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '')

    // Garantir l'unicité du slug
    const existing = db.select().from(categories).all()
    let slug = base
    let n = 1
    while (existing.some(c => c.slug === slug)) {
      slug = `${base}-${n++}`
    }

    const maxOrder = existing.reduce((m, c) => Math.max(m, c.sortOrder ?? 0), 0)

    const cat = {
      id:        createId(),
      name,
      slug,
      icon,
      color,
      isSystem:  false,
      sortOrder: sortOrder ?? maxOrder + 1,
    }
    db.insert(categories).values(cat).run()

    return NextResponse.json(cat, { status: 201 })
  } catch (err) {
    console.error('[POST /api/categories]', err)
    return NextResponse.json({ error: 'Erreur de création' }, { status: 500 })
  }
}
