import {
  sqliteTable,
  text,
  integer,
  real,
  index,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core'
import { sql } from 'drizzle-orm'

const timestamp = (name: string) =>
  text(name).default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`)

// ─── CONFIG (single user, V1) ─────────────────────────────────────────────────

export const config = sqliteTable('config', {
  id:       text('id').primaryKey().default('default'),
  income:   real('income').notNull().default(0),
  timezone: text('timezone').notNull().default('Africa/Douala'),
  currency: text('currency').notNull().default('XAF'),
  setupDone: integer('setup_done', { mode: 'boolean' }).default(false),

  // Auth (single user)
  email:        text('email'),
  passwordHash: text('password_hash'),
  totpSecret:   text('totp_secret'),   // En clair pour V1 (chiffrement en V2)
  totpEnabled:  integer('totp_enabled', { mode: 'boolean' }).default(false),

  // Objectif d'épargne
  savingsGoalMonthly: real('savings_goal_monthly').default(0),
  savingsGoalTotal:   real('savings_goal_total').default(0),
  savingsGoalLabel:   text('savings_goal_label'),

  updatedAt: timestamp('updated_at').notNull(),
})

// ─── SESSIONS ─────────────────────────────────────────────────────────────────

export const sessions = sqliteTable('sessions', {
  id:        text('id').primaryKey(),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: text('expires_at').notNull(),
  createdAt: timestamp('created_at').notNull(),
  userAgent: text('user_agent'),
}, (t) => [
  index('sessions_token_idx').on(t.tokenHash),
  index('sessions_expires_idx').on(t.expiresAt),
])

// ─── CATEGORIES ───────────────────────────────────────────────────────────────

export const categories = sqliteTable('categories', {
  id:          text('id').primaryKey(),
  name:        text('name').notNull(),
  slug:        text('slug').notNull().unique(),
  icon:        text('icon'),
  color:       text('color'),
  isSystem:    integer('is_system', { mode: 'boolean' }).default(false),
  sortOrder:   integer('sort_order').default(0),
})

// ─── BUDGETS ──────────────────────────────────────────────────────────────────

export const budgets = sqliteTable('budgets', {
  id:         text('id').primaryKey(),
  categoryId: text('category_id').notNull().references(() => categories.id),
  month:      integer('month').notNull(),
  year:       integer('year').notNull(),
  allocated:  real('allocated').notNull(),
  rolloverEnabled: integer('rollover_enabled', { mode: 'boolean' }).default(false),
  rolloverAmount:  real('rollover_amount').default(0),
}, (t) => [
  uniqueIndex('budgets_unique').on(t.categoryId, t.month, t.year),
  index('budgets_month_idx').on(t.year, t.month),
])

// ─── TRANSACTIONS ─────────────────────────────────────────────────────────────

export const transactions = sqliteTable('transactions', {
  id:         text('id').primaryKey(),
  categoryId: text('category_id').notNull().references(() => categories.id),
  amount:     real('amount').notNull(),
  type:       text('type', { enum: ['EXPENSE', 'INCOME'] }).notNull(),
  label:      text('label').notNull(),
  note:       text('note'),
  date:       text('date').notNull().default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
  isVoid:     integer('is_void', { mode: 'boolean' }).default(false),
  voidedAt:   text('voided_at'),
  voidReason: text('void_reason'),
  linkedTransactionId: text('linked_transaction_id'),
  createdAt:  timestamp('created_at').notNull(),
}, (t) => [
  index('tx_date_idx').on(t.date),
  index('tx_category_idx').on(t.categoryId, t.date),
  index('tx_void_idx').on(t.isVoid, t.date),
])

// ─── INCOME SOURCES ───────────────────────────────────────────────────────────
// Sources de revenus configurées (récurrentes ou ponctuelles)

export const incomeSources = sqliteTable('income_sources', {
  id:          text('id').primaryKey(),
  label:       text('label').notNull(),              // "Salaire principal", "Freelance", "Loyer perçu"
  amount:      real('amount').notNull(),
  frequency:   text('frequency', {
    enum: ['monthly', 'quarterly', 'annual', 'one_time']
  }).notNull().default('monthly'),
  isActive:    integer('is_active', { mode: 'boolean' }).default(true),
  createdAt:   timestamp('created_at').notNull(),
})

// ─── INCOMES ──────────────────────────────────────────────────────────────────
// Occurrences réelles (une par mois par source)

export const incomes = sqliteTable('incomes', {
  id:       text('id').primaryKey(),
  sourceId: text('source_id').references(() => incomeSources.id),
  amount:   real('amount').notNull(),
  label:    text('label').notNull(),
  month:    integer('month').notNull(),
  year:     integer('year').notNull(),
  date:     timestamp('date').notNull(),
}, (t) => [
  index('incomes_month_idx').on(t.year, t.month),
])

// ─── TYPES ────────────────────────────────────────────────────────────────────

export type Config        = typeof config.$inferSelect
export type Session       = typeof sessions.$inferSelect
export type Category      = typeof categories.$inferSelect
export type Budget        = typeof budgets.$inferSelect
export type NewBudget     = typeof budgets.$inferInsert
export type Transaction   = typeof transactions.$inferSelect
export type NewTransaction = typeof transactions.$inferInsert
export type IncomeSource  = typeof incomeSources.$inferSelect
export type Income        = typeof incomes.$inferSelect
