export type CategoryStatus = 'SAVE' | 'GOOD' | 'WATCH' | 'REDZONE' | 'BLOWN'
export type ScoreLabel = 'EXCELLENT' | 'BON' | 'TENDU' | 'CRITIQUE' | 'DÉSASTRE'

export interface CategoryBurn {
  categoryId:      string
  name:            string
  icon:            string | null
  color:           string | null
  allocated:       number
  rollover:        number
  effectiveBudget: number
  spent:           number
  remaining:       number
  burnRate:        number
  expectedBurn:    number
  drift:           number
  projectedEOM:    number
  projectedSurplus: number
  dailyAllowance:  number
  status:          CategoryStatus
}

export interface FinancialHealthReport {
  generatedAt:  string
  month:        number
  year:         number
  timezone:     string
  daysInMonth:     number
  currentDay:      number
  daysLeft:        number
  monthProgress:   number
  totalIncome:       number
  totalAllocated:    number
  totalEffective:    number
  totalSpent:        number
  totalRemaining:    number
  unbudgetedSpend:   number
  savingsRate:       number
  dailyLivingBudget:  number
  projectedMonthEnd:  number
  projectedSurplus:   number
  healthScore:  number
  scoreLabel:   ScoreLabel
  categories:   CategoryBurn[]
  warnings:     string[]
}
