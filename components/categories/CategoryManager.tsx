'use client'

import { useState } from 'react'
import {
  Plus, Trash2, Pencil, Check, X, GripVertical,
  ShoppingCart, Car, Home, Smartphone, HeartPulse,
  Film, Shirt, BookOpen, PiggyBank, MoreHorizontal,
  Utensils, Zap, Wifi, Baby, Dumbbell, Coffee, Plane,
  Briefcase, Music, Gamepad2, Gift, Bus, Bike, Dog,
  Building2, CreditCard, Fuel, Scissors, Stethoscope,
  GraduationCap, Wrench, Soup, ShoppingBag,
} from 'lucide-react'

// ─── Palette d'icônes disponibles ─────────────────────────────────────────────

export const AVAILABLE_ICONS: Array<{ key: string; Icon: React.ComponentType<{ size?: number; style?: React.CSSProperties; className?: string }> }> = [
  { key: 'shopping-cart',   Icon: ShoppingCart },
  { key: 'utensils',        Icon: Utensils },
  { key: 'soup',            Icon: Soup },
  { key: 'coffee',          Icon: Coffee },
  { key: 'car',             Icon: Car },
  { key: 'bus',             Icon: Bus },
  { key: 'bike',            Icon: Bike },
  { key: 'fuel',            Icon: Fuel },
  { key: 'plane',           Icon: Plane },
  { key: 'home',            Icon: Home },
  { key: 'building-2',      Icon: Building2 },
  { key: 'smartphone',      Icon: Smartphone },
  { key: 'wifi',            Icon: Wifi },
  { key: 'zap',             Icon: Zap },
  { key: 'heart-pulse',     Icon: HeartPulse },
  { key: 'stethoscope',     Icon: Stethoscope },
  { key: 'film',            Icon: Film },
  { key: 'music',           Icon: Music },
  { key: 'gamepad-2',       Icon: Gamepad2 },
  { key: 'shirt',           Icon: Shirt },
  { key: 'scissors',        Icon: Scissors },
  { key: 'shopping-bag',    Icon: ShoppingBag },
  { key: 'book-open',       Icon: BookOpen },
  { key: 'graduation-cap',  Icon: GraduationCap },
  { key: 'piggy-bank',      Icon: PiggyBank },
  { key: 'credit-card',     Icon: CreditCard },
  { key: 'dumbbell',        Icon: Dumbbell },
  { key: 'baby',            Icon: Baby },
  { key: 'dog',             Icon: Dog },
  { key: 'briefcase',       Icon: Briefcase },
  { key: 'wrench',          Icon: Wrench },
  { key: 'gift',            Icon: Gift },
  { key: 'more-horizontal', Icon: MoreHorizontal },
]

const ICON_MAP = Object.fromEntries(AVAILABLE_ICONS.map(({ key, Icon }) => [key, Icon]))

export function getIcon(key: string | null): React.ComponentType<{ size?: number; style?: React.CSSProperties; className?: string }> {
  return ICON_MAP[key ?? ''] ?? MoreHorizontal
}

// ─── Palette de couleurs ──────────────────────────────────────────────────────

export const COLORS = [
  '#22c55e', '#16a34a', '#86efac',  // verts
  '#3b82f6', '#1d4ed8', '#93c5fd',  // bleus
  '#8b5cf6', '#6d28d9', '#c4b5fd',  // violets
  '#06b6d4', '#0e7490', '#67e8f9',  // cyan
  '#f43f5e', '#be123c', '#fca5a5',  // roses/rouges
  '#f97316', '#c2410c', '#fdba74',  // oranges
  '#eab308', '#a16207', '#fde047',  // jaunes
  '#ec4899', '#9d174d', '#f9a8d4',  // pinks
  '#14b8a6', '#0f766e', '#5eead4',  // teal
  '#71717a', '#3f3f46', '#d4d4d8',  // gris
]

// ─── Types ────────────────────────────────────────────────────────────────────

export interface CategoryLocal {
  id: string
  slug: string
  name: string
  icon: string | null
  color: string | null
  isSystem: boolean
  sortOrder: number
  // État local seulement
  enabled: boolean    // inclus dans le budget
  isNew?: boolean     // créé localement, pas encore en DB
  deleted?: boolean   // marqué pour suppression
}

interface Props {
  categories: CategoryLocal[]
  onChange: (cats: CategoryLocal[]) => void
  compact?: boolean  // mode compact pour le setup
}

// ─── Composant ────────────────────────────────────────────────────────────────

export function CategoryManager({ categories: cats, onChange, compact = false }: Props) {
  const [editingId, setEditingId]     = useState<string | null>(null)
  const [showAdd, setShowAdd]         = useState(false)
  const [newName, setNewName]         = useState('')
  const [newIcon, setNewIcon]         = useState('more-horizontal')
  const [newColor, setNewColor]       = useState('#3b82f6')
  const [editName, setEditName]       = useState('')
  const [editIcon, setEditIcon]       = useState('')
  const [editColor, setEditColor]     = useState('')
  const [showIconPicker, setShowIconPicker] = useState<string | null>(null) // 'new' | id

  const visible = cats.filter(c => !c.deleted)

  // ── Activer/désactiver ────────────────────────────────────────────────────
  const toggle = (id: string) => {
    onChange(cats.map(c => c.id === id ? { ...c, enabled: !c.enabled } : c))
  }

  // ── Commencer édition ─────────────────────────────────────────────────────
  const startEdit = (cat: CategoryLocal) => {
    setEditingId(cat.id)
    setEditName(cat.name)
    setEditIcon(cat.icon ?? 'more-horizontal')
    setEditColor(cat.color ?? '#71717a')
    setShowIconPicker(null)
  }

  const saveEdit = (id: string) => {
    if (!editName.trim()) return
    onChange(cats.map(c =>
      c.id === id
        ? { ...c, name: editName.trim(), icon: editIcon, color: editColor }
        : c
    ))
    setEditingId(null)
    setShowIconPicker(null)
  }

  const cancelEdit = () => {
    setEditingId(null)
    setShowIconPicker(null)
  }

  // ── Supprimer ─────────────────────────────────────────────────────────────
  const remove = (id: string) => {
    onChange(cats.map(c => c.id === id ? { ...c, deleted: true } : c))
  }

  // ── Ajouter nouvelle catégorie ────────────────────────────────────────────
  const addCategory = () => {
    if (!newName.trim()) return
    const id = `new-${Date.now()}`
    const base = newName.toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '')
    const slug = base || id

    onChange([...cats, {
      id, slug, name: newName.trim(),
      icon: newIcon, color: newColor,
      isSystem: false, sortOrder: cats.length + 1,
      enabled: true, isNew: true,
    }])
    setNewName('')
    setNewIcon('more-horizontal')
    setNewColor('#3b82f6')
    setShowAdd(false)
    setShowIconPicker(null)
  }

  return (
    <div className="flex flex-col gap-2">
      {/* Liste */}
      {visible.map(cat => {
        const Icon = getIcon(editingId === cat.id ? editIcon : cat.icon)
        const color = editingId === cat.id ? editColor : (cat.color ?? '#71717a')
        const isEditing = editingId === cat.id

        return (
          <div
            key={cat.id}
            className={`
              rounded-xl border transition-all
              ${cat.enabled
                ? 'bg-zinc-900 border-zinc-800'
                : 'bg-zinc-950 border-zinc-900 opacity-50'}
            `}
          >
            {isEditing ? (
              /* ── Mode édition ── */
              <div className="p-3 flex flex-col gap-3">
                <div className="flex items-center gap-2">
                  {/* Icône cliquable */}
                  <button
                    type="button"
                    onClick={() => setShowIconPicker(showIconPicker === cat.id ? null : cat.id)}
                    className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 border border-zinc-700 hover:border-zinc-500 transition-colors"
                    style={{ backgroundColor: `${editColor}22` }}
                  >
                    <Icon size={18} style={{ color: editColor }} />
                  </button>

                  {/* Nom */}
                  <input
                    type="text"
                    value={editName}
                    onChange={e => setEditName(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && saveEdit(cat.id)}
                    className="flex-1 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-1.5 text-sm text-zinc-100 focus:outline-none focus:border-zinc-500"
                    autoFocus
                  />

                  {/* Actions */}
                  <button onClick={() => saveEdit(cat.id)} className="w-7 h-7 rounded-full bg-green-600/30 text-green-400 flex items-center justify-center hover:bg-green-600/50">
                    <Check size={13} />
                  </button>
                  <button onClick={cancelEdit} className="w-7 h-7 rounded-full bg-zinc-800 text-zinc-400 flex items-center justify-center hover:text-zinc-200">
                    <X size={13} />
                  </button>
                </div>

                {/* Sélecteur icône */}
                {showIconPicker === cat.id && (
                  <IconPicker
                    selected={editIcon}
                    color={editColor}
                    onSelectIcon={setEditIcon}
                    onSelectColor={setEditColor}
                  />
                )}
              </div>
            ) : (
              /* ── Mode affichage ── */
              <div className="flex items-center gap-3 px-3 py-2.5">
                {/* Toggle */}
                <button
                  type="button"
                  onClick={() => toggle(cat.id)}
                  className={`
                    w-4 h-4 rounded flex items-center justify-center flex-shrink-0 border transition-all
                    ${cat.enabled
                      ? 'bg-zinc-100 border-zinc-100'
                      : 'bg-transparent border-zinc-700'}
                  `}
                >
                  {cat.enabled && <Check size={10} className="text-zinc-950" />}
                </button>

                {/* Icône */}
                <div
                  className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0"
                  style={{ backgroundColor: `${color}22` }}
                >
                  <Icon size={15} style={{ color }} />
                </div>

                {/* Nom */}
                <span className="flex-1 text-sm text-zinc-200 truncate">{cat.name}</span>

                {/* Drag handle + actions */}
                {!compact && <GripVertical size={14} className="text-zinc-700 cursor-grab" />}

                {!cat.isSystem && (
                  <>
                    <button
                      type="button"
                      onClick={() => startEdit(cat)}
                      className="w-6 h-6 rounded-full text-zinc-600 hover:text-zinc-300 flex items-center justify-center transition-colors"
                    >
                      <Pencil size={11} />
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(cat.id)}
                      className="w-6 h-6 rounded-full text-zinc-700 hover:text-red-400 flex items-center justify-center transition-colors"
                    >
                      <Trash2 size={11} />
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        )
      })}

      {/* Formulaire nouvelle catégorie */}
      {showAdd ? (
        <div className="bg-zinc-900 border border-zinc-700 rounded-xl p-3 flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowIconPicker(showIconPicker === 'new' ? null : 'new')}
              className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 border border-zinc-700 hover:border-zinc-500 transition-colors"
              style={{ backgroundColor: `${newColor}22` }}
            >
              {(() => { const Icon = getIcon(newIcon); return <Icon size={18} style={{ color: newColor }} /> })()}
            </button>

            <input
              type="text"
              placeholder="Nom de la catégorie..."
              value={newName}
              onChange={e => setNewName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && addCategory()}
              className="flex-1 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-1.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500"
              autoFocus
            />

            <button
              type="button"
              onClick={addCategory}
              disabled={!newName.trim()}
              className="w-7 h-7 rounded-full bg-zinc-100 disabled:bg-zinc-800 text-zinc-950 disabled:text-zinc-600 flex items-center justify-center"
            >
              <Check size={13} />
            </button>
            <button
              type="button"
              onClick={() => { setShowAdd(false); setShowIconPicker(null) }}
              className="w-7 h-7 rounded-full bg-zinc-800 text-zinc-400 flex items-center justify-center hover:text-zinc-200"
            >
              <X size={13} />
            </button>
          </div>

          {showIconPicker === 'new' && (
            <IconPicker
              selected={newIcon}
              color={newColor}
              onSelectIcon={setNewIcon}
              onSelectColor={setNewColor}
            />
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="flex items-center justify-center gap-2 py-2.5 rounded-xl border border-dashed border-zinc-800 text-sm text-zinc-500 hover:border-zinc-600 hover:text-zinc-300 transition-all"
        >
          <Plus size={14} /> Ajouter une catégorie
        </button>
      )}
    </div>
  )
}

// ─── Sélecteur icône + couleur ────────────────────────────────────────────────

function IconPicker({
  selected, color,
  onSelectIcon, onSelectColor,
}: {
  selected: string
  color: string
  onSelectIcon: (k: string) => void
  onSelectColor: (c: string) => void
}) {
  return (
    <div className="flex flex-col gap-3 bg-zinc-800 rounded-xl p-3">
      {/* Icônes */}
      <div>
        <div className="text-[10px] text-zinc-500 uppercase tracking-wider mb-2">Icône</div>
        <div className="grid grid-cols-8 gap-1.5">
          {AVAILABLE_ICONS.map(({ key, Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => onSelectIcon(key)}
              className={`
                w-8 h-8 rounded-lg flex items-center justify-center transition-all
                ${selected === key
                  ? 'bg-zinc-100 text-zinc-900'
                  : 'bg-zinc-700 text-zinc-400 hover:bg-zinc-600 hover:text-zinc-200'}
              `}
            >
              <Icon size={15} />
            </button>
          ))}
        </div>
      </div>

      {/* Couleurs */}
      <div>
        <div className="text-[10px] text-zinc-500 uppercase tracking-wider mb-2">Couleur</div>
        <div className="flex flex-wrap gap-1.5">
          {COLORS.map(c => (
            <button
              key={c}
              type="button"
              onClick={() => onSelectColor(c)}
              className={`
                w-6 h-6 rounded-full transition-transform
                ${color === c ? 'scale-125 ring-2 ring-white/50 ring-offset-1 ring-offset-zinc-800' : 'hover:scale-110'}
              `}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>
      </div>
    </div>
  )
}
