'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { Plus, X, Check, ChevronDown, Loader2 } from 'lucide-react'
import {
  ShoppingCart, Car, Home, Smartphone, HeartPulse,
  Film, Shirt, BookOpen, PiggyBank, MoreHorizontal,
} from 'lucide-react'
import { useMutation, useQueryClient, useQuery } from '@tanstack/react-query'
import type { Category } from '@/lib/db/schema'
import { fmtXAF } from '@/lib/financial-engine/format'

const ICONS: Record<string, React.ComponentType<{ size?: number; className?: string }>> = {
  'shopping-cart':   ShoppingCart,
  'car':             Car,
  'home':            Home,
  'smartphone':      Smartphone,
  'heart-pulse':     HeartPulse,
  'film':            Film,
  'shirt':           Shirt,
  'book-open':       BookOpen,
  'piggy-bank':      PiggyBank,
  'more-horizontal': MoreHorizontal,
}

interface QuickAddProps {
  onSuccess?: () => void
}

export function QuickAdd({ onSuccess }: QuickAddProps) {
  const [open, setOpen] = useState(false)
  const [amount, setAmount]       = useState('')
  const [label, setLabel]         = useState('')
  const [selectedCat, setSelectedCat] = useState<Category | null>(null)
  const [type, setType]           = useState<'EXPENSE' | 'INCOME'>('EXPENSE')
  const [showCats, setShowCats]   = useState(false)
  const [success, setSuccess]     = useState(false)

  const amountRef = useRef<HTMLInputElement>(null)
  const queryClient = useQueryClient()

  const { data: categories = [] } = useQuery<Category[]>({
    queryKey: ['categories'],
    queryFn: () => fetch('/api/categories').then(r => r.json()),
  })

  // Focus sur le montant à l'ouverture
  useEffect(() => {
    if (open) {
      setTimeout(() => amountRef.current?.focus(), 80)
    }
  }, [open])

  // Fermer avec Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  const { mutate, isPending } = useMutation({
    mutationFn: async (data: {
      amount: number
      label: string
      categoryId: string
      type: 'EXPENSE' | 'INCOME'
    }) => {
      const res = await fetch('/api/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
      if (!res.ok) throw new Error('Erreur')
      return res.json()
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['report'] })
      queryClient.invalidateQueries({ queryKey: ['transactions'] })
      setSuccess(true)
      setTimeout(() => {
        setOpen(false)
        setSuccess(false)
        setAmount('')
        setLabel('')
        setSelectedCat(null)
        setType('EXPENSE')
        onSuccess?.()
      }, 700)
    },
  })

  const handleSubmit = useCallback(() => {
    const numAmount = parseFloat(amount.replace(/\s/g, '').replace(',', '.'))
    if (!numAmount || numAmount <= 0 || !selectedCat) return

    mutate({
      amount: numAmount,
      label: label.trim() || selectedCat.name,
      categoryId: selectedCat.id,
      type,
    })
  }, [amount, label, selectedCat, type, mutate])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleSubmit()
  }

  const numAmount = parseFloat(amount.replace(/\s/g, '').replace(',', '.')) || 0
  const isValid = numAmount > 0 && !!selectedCat

  return (
    <>
      {/* Overlay */}
      {open && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40"
          onClick={() => setOpen(false)}
        />
      )}

      {/* Panneau slide-up */}
      <div
        className={`
          fixed bottom-0 left-0 right-0 z-50
          bg-zinc-950 rounded-t-3xl border-t border-zinc-800
          transition-transform duration-300 ease-out
          ${open ? 'translate-y-0' : 'translate-y-full'}
        `}
      >
        {/* Poignée */}
        <div className="flex justify-center pt-3 pb-2">
          <div className="w-10 h-1 bg-zinc-700 rounded-full" />
        </div>

        <div className="px-5 pb-8 flex flex-col gap-4">
          {/* Header */}
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-zinc-100">
              Nouvelle transaction
            </h2>
            <button
              onClick={() => setOpen(false)}
              className="w-7 h-7 rounded-full bg-zinc-800 flex items-center justify-center text-zinc-400 hover:text-zinc-200"
            >
              <X size={14} />
            </button>
          </div>

          {/* Type toggle */}
          <div className="flex bg-zinc-900 p-1 rounded-xl gap-1">
            <button
              onClick={() => setType('EXPENSE')}
              className={`
                flex-1 py-1.5 rounded-lg text-xs font-medium transition-all
                ${type === 'EXPENSE'
                  ? 'bg-zinc-700 text-zinc-100'
                  : 'text-zinc-500 hover:text-zinc-300'}
              `}
            >
              Dépense
            </button>
            <button
              onClick={() => setType('INCOME')}
              className={`
                flex-1 py-1.5 rounded-lg text-xs font-medium transition-all
                ${type === 'INCOME'
                  ? 'bg-green-600/80 text-white'
                  : 'text-zinc-500 hover:text-zinc-300'}
              `}
            >
              Entrée d&apos;argent
            </button>
          </div>

          {/* Montant — gros champ */}
          <div className="relative">
            <input
              ref={amountRef}
              type="number"
              inputMode="decimal"
              placeholder="0"
              value={amount}
              onChange={e => setAmount(e.target.value)}
              onKeyDown={handleKeyDown}
              className={`
                w-full bg-zinc-900 rounded-2xl px-5 py-4
                text-3xl font-bold tabular-nums text-right text-zinc-100
                placeholder:text-zinc-700 border border-zinc-800
                focus:outline-none focus:border-zinc-600
              `}
            />
            <div className="absolute left-5 top-1/2 -translate-y-1/2 text-sm font-medium text-zinc-500">
              XAF
            </div>
            {numAmount > 0 && (
              <div className="absolute right-5 bottom-2 text-xs text-zinc-600 tabular-nums">
                {fmtXAF(numAmount)}
              </div>
            )}
          </div>

          {/* Libellé */}
          <input
            type="text"
            placeholder="Libellé (optionnel)"
            value={label}
            onChange={e => setLabel(e.target.value)}
            onKeyDown={handleKeyDown}
            className={`
              w-full bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3
              text-sm text-zinc-200 placeholder:text-zinc-600
              focus:outline-none focus:border-zinc-600
            `}
          />

          {/* Sélection catégorie */}
          <div className="relative">
            <button
              onClick={() => setShowCats(!showCats)}
              className={`
                w-full bg-zinc-900 border rounded-xl px-4 py-3
                flex items-center justify-between
                text-sm transition-all
                ${selectedCat
                  ? 'border-zinc-700 text-zinc-200'
                  : 'border-zinc-800 text-zinc-500'}
                ${showCats ? 'border-zinc-600' : ''}
              `}
            >
              <div className="flex items-center gap-2">
                {selectedCat ? (
                  <>
                    <div
                      className="w-5 h-5 rounded-md flex items-center justify-center"
                      style={{ backgroundColor: `${selectedCat.color}22` }}
                    >
                      {(() => {
                        const Icon = ICONS[selectedCat.icon ?? ''] ?? MoreHorizontal
                        return <Icon size={12} style={{ color: selectedCat.color ?? '#71717a' }} />
                      })()}
                    </div>
                    <span>{selectedCat.name}</span>
                  </>
                ) : (
                  <span>Choisir une catégorie</span>
                )}
              </div>
              <ChevronDown
                size={14}
                className={`text-zinc-500 transition-transform ${showCats ? 'rotate-180' : ''}`}
              />
            </button>

            {/* Dropdown catégories */}
            {showCats && (
              <div className="absolute bottom-full left-0 right-0 mb-2 bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden shadow-2xl z-10">
                <div className="grid grid-cols-2 gap-1 p-2 max-h-48 overflow-y-auto">
                  {categories.map(cat => {
                    const Icon = ICONS[cat.icon ?? ''] ?? MoreHorizontal
                    return (
                      <button
                        key={cat.id}
                        onClick={() => {
                          setSelectedCat(cat)
                          setShowCats(false)
                        }}
                        className={`
                          flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-left
                          transition-all
                          ${selectedCat?.id === cat.id
                            ? 'bg-zinc-700 text-zinc-100'
                            : 'hover:bg-zinc-800 text-zinc-300'}
                        `}
                      >
                        <div
                          className="w-5 h-5 rounded-md flex items-center justify-center flex-shrink-0"
                          style={{ backgroundColor: `${cat.color}22` }}
                        >
                          <Icon size={11} style={{ color: cat.color ?? '#71717a' }} />
                        </div>
                        <span className="truncate">{cat.name}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Bouton valider */}
          <button
            onClick={handleSubmit}
            disabled={!isValid || isPending}
            className={`
              w-full py-4 rounded-2xl font-semibold text-sm
              flex items-center justify-center gap-2
              transition-all duration-200
              ${success
                ? 'bg-green-500 text-white'
                : isValid && !isPending
                  ? type === 'INCOME'
                    ? 'bg-green-600 hover:bg-green-500 text-white'
                    : 'bg-zinc-100 hover:bg-white text-zinc-950'
                  : 'bg-zinc-800 text-zinc-600 cursor-not-allowed'}
            `}
          >
            {success ? (
              <><Check size={16} /> Enregistré !</>
            ) : isPending ? (
              <><Loader2 size={16} className="animate-spin" /> Enregistrement...</>
            ) : (
              <>
                {type === 'EXPENSE' ? 'Enregistrer la dépense' : 'Enregistrer l\'entrée'}
                {isValid && numAmount > 0 && (
                  <span className="ml-1 opacity-60">· {fmtXAF(numAmount)}</span>
                )}
              </>
            )}
          </button>
        </div>
      </div>

      {/* Bouton flottant */}
      {!open && (
        <button
          onClick={() => setOpen(true)}
          className={`
            fixed bottom-6 right-5 z-40
            w-14 h-14 rounded-full bg-zinc-100 text-zinc-950
            flex items-center justify-center shadow-2xl
            hover:bg-white hover:scale-105 active:scale-95
            transition-all duration-150
          `}
          aria-label="Ajouter une transaction"
        >
          <Plus size={22} strokeWidth={2.5} />
        </button>
      )}
    </>
  )
}
