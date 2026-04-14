import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { computeHealthReport } from '@/lib/financial-engine/compute'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const report = computeHealthReport(db)
    return NextResponse.json(report)
  } catch (err) {
    console.error('[GET /api/reports/current]', err)
    return NextResponse.json({ error: 'Erreur de calcul du rapport' }, { status: 500 })
  }
}
