import { redirect } from 'next/navigation'
import { db } from '@/lib/db'
import { config } from '@/lib/db/schema'
import { Dashboard } from '@/components/dashboard/Dashboard'

export const dynamic = 'force-dynamic'

export default function Home() {
  // Sélection explicite pour éviter les erreurs sur colonnes manquantes
  const cfg = db
    .select({ setupDone: config.setupDone })
    .from(config)
    .get()

  if (!cfg?.setupDone) {
    redirect('/setup')
  }

  return <Dashboard />
}
