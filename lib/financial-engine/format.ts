// Formatage XAF avec séparateurs de milliers
export function fmtXAF(amount: number): string {
  return new Intl.NumberFormat('fr-CM', {
    style: 'currency',
    currency: 'XAF',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.abs(amount))
}

// Format court : "150 000" sans le sigle
export function fmtNum(amount: number): string {
  return new Intl.NumberFormat('fr-CM', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount)
}

// Suffixe court : "150k" pour les grands montants
export function fmtShort(amount: number): string {
  if (Math.abs(amount) >= 1_000_000) {
    return `${(amount / 1_000_000).toFixed(1)}M`
  }
  if (Math.abs(amount) >= 1_000) {
    return `${(amount / 1_000).toFixed(0)}k`
  }
  return fmtNum(amount)
}

export function fmtPercent(ratio: number): string {
  return `${Math.round(ratio * 100)}%`
}
