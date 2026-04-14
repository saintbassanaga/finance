import { z } from 'zod'

export const CreateTransactionSchema = z.object({
  categoryId: z.string().min(1),
  amount:     z.number().positive('Le montant doit être positif'),
  type:       z.enum(['EXPENSE', 'INCOME']).default('EXPENSE'),
  label:      z.string().min(1, 'Le libellé est requis').max(200),
  note:       z.string().max(500).optional(),
  date:       z.string().datetime().optional(),
})

export const IncomeSourceSchema = z.object({
  label:     z.string().min(1, 'Le libellé est requis').max(100),
  amount:    z.number().positive('Le montant doit être positif'),
  frequency: z.enum(['monthly', 'quarterly', 'annual', 'one_time']).default('monthly'),
})

export const SavingsGoalSchema = z.object({
  monthly: z.number().min(0),
  total:   z.number().min(0).optional(),
  label:   z.string().max(100).optional(),
})

export const SetupSchema = z.object({
  incomeSources: z.array(IncomeSourceSchema).min(1, 'Au moins une source de revenu'),
  savingsGoal: SavingsGoalSchema,
  budgets: z.array(z.object({
    categoryId: z.string().min(1),
    allocated:  z.number().min(0),
  })),
})

export const CreateBudgetSchema = z.object({
  categoryId: z.string().min(1),
  month:      z.number().int().min(1).max(12),
  year:       z.number().int().min(2020).max(2100),
  allocated:  z.number().min(0),
})

export type CreateTransactionInput = z.infer<typeof CreateTransactionSchema>
export type IncomeSourceInput      = z.infer<typeof IncomeSourceSchema>
export type SavingsGoalInput       = z.infer<typeof SavingsGoalSchema>
export type SetupInput             = z.infer<typeof SetupSchema>
export type CreateBudgetInput      = z.infer<typeof CreateBudgetSchema>
