# Anti-Dérive Budgétaire — Analyse technique complète

> **Profil** : Développeur Senior Backend Java/Spring · Stack cible : Full TypeScript · Déploiement : Cloudflare (Pages + Workers + D1)

---

## Table des matières

1. [Repositionnement du projet](#1-repositionnement-du-projet)
2. [Ce que l'outil doit vraiment faire](#2-ce-que-loutil-doit-vraiment-faire)
3. [Analyse du domaine métier](#3-analyse-du-domaine-métier)
4. [Stack technique — Choix définitifs](#4-stack-technique--choix-définitifs)
5. [Architecture — Vue d'ensemble](#5-architecture--vue-densemble)
6. [Schéma de données — Drizzle ORM + D1](#6-schéma-de-données--drizzle-orm--d1)
7. [Logique financière — Le moteur de calcul](#7-logique-financière--le-moteur-de-calcul)
8. [Intelligence — ML réaliste et actionnable](#8-intelligence--ml-réaliste-et-actionnable)
9. [Sécurité — Ce qui ne peut pas attendre](#9-sécurité--ce-qui-ne-peut-pas-attendre)
10. [Structure du monorepo](#10-structure-du-monorepo)
11. [Roadmap V1 → V3](#11-roadmap-v1--v3)
12. [Décisions à prendre avant la première ligne](#12-décisions-à-prendre-avant-la-première-ligne)

---

## 1. Repositionnement du projet

### Le vrai problème

La plupart des outils de suivi financier échouent pour une raison simple : ils sont passifs. Tu notes, tu constates, tu oublies. L'objectif ici est différent : un **tableau de bord réactif**. Tu saisis, tout se recalcule instantanément, et l'interface te dit où tu en es visuellement. Comme un cockpit.

La différence avec un tracker classique : **la rétroaction est immédiate et visuelle**. Tu vois l'impact de chaque dépense au moment où tu la saisis. C'est ça qui crée le réflexe de rééducation — pas une alerte le lendemain, mais la résistance visuelle au moment de l'acte.

### Ce qu'on supprime vs ce qu'on garde

**Supprimé** (complexité inutile en V1) :
- Cron Triggers et alertes push
- Cloudflare Queues
- Parsing SMS Mobile Money automatique
- Telegram Bot
- Comparaison multi-mois (disponible après 3 mois de données)

**Gardé et optimisé** :
- Saisie ultra-rapide (< 5 secondes)
- Recalcul instantané à chaque transaction
- États visuels par catégorie (SAVE / GOOD / WATCH / REDZONE / BLOWN)
- Reste à vivre journalier dynamique
- Projection de fin de mois en devise réelle
- ML de catégorisation automatique incrémental

---

## 2. Ce que l'outil doit vraiment faire

### Les cinq états visuels

Chaque catégorie de budget affiche un état précis, pas juste une couleur :

| État | Condition | Couleur | Signification |
|------|-----------|---------|---------------|
| `SAVE` | burnRate < monthProgress - 0.10 | Vert | Tu consommes moins vite que le rythme du mois |
| `GOOD` | drift entre -10% et +10% | Bleu | Cadence normale, rien à signaler |
| `WATCH` | drift entre +10% et +20% | Jaune | Légèrement en avance, surveiller |
| `REDZONE` | drift > +20% ou projection dépasse budget | Orange | Trajectoire de dépassement |
| `BLOWN` | burnRate >= 1.0 | Rouge | Budget dépassé ce mois |

> `drift = burnRate - monthProgress` — la différence entre ce que tu as consommé et ce que tu aurais dû consommer à ce stade du mois.

### Ce qui se recalcule à chaque saisie

En cascade, dans cet ordre :

1. **Total dépensé** de la catégorie concernée
2. **Statut visuel** de la catégorie (changement immédiat si seuil franchi)
3. **Reste à vivre global** = `(totalBudget - totalSpent) / joursRestants`
4. **Pronostic global** = état synthétique de l'ensemble des catégories
5. **Projection fin de mois** = estimation concrète en XAF, pas un score abstrait

### La hiérarchie de l'information à l'écran

```
PREMIER REGARD (< 2 secondes)
├── Reste à vivre : X XAF/jour
└── Pronostic global : GOOD / REDZONE / ...

DEUXIÈME REGARD
└── Catégories avec barre de progression colorée + statut

TROISIÈME REGARD (sur tap/clic)
└── Détail catégorie : transactions du mois + projection

ACTION TOUJOURS VISIBLE
└── Bouton saisie rapide — jamais caché, jamais scrollé
```

---

## 3. Analyse du domaine métier

### La complexité cachée du "budget mensuel"

#### Question 1 — Rollover

Que se passe-t-il avec le solde non dépensé du mois précédent ? Trois options :

- **Pas de rollover** : chaque mois repart de zéro. Simple, comparable, mais psychologiquement punitif.
- **Rollover positif** : le solde restant s'ajoute au mois suivant. Récompense la bonne gestion mais complique les comparaisons.
- **Rollover configurable par catégorie** : le meilleur compromis. Alimentation sans rollover, Épargne avec rollover.

**Recommandation** : rollover configurable par catégorie, désactivé par défaut. Le champ `rolloverEnabled` sur le budget décide.

#### Question 2 — Dépenses récurrentes

Le loyer, les abonnements, les factures fixes — ces montants sont connus à l'avance. Un système réactif doit les pré-comptabiliser dès le 1er du mois comme "dépense virtuelle programmée". Sinon le score du 1er du mois est artificiellement excellent alors que 60% des charges arrivent le 5.

Solution : le flag `isRecurring` sur une transaction crée une **occurrence fantôme** au début du mois, visible dans le calcul de trajectoire mais pas dans l'historique des transactions réelles.

#### Question 3 — Budget vs Revenu

La somme des budgets catégoriels peut :
- **Dépasser le revenu** → erreur de planification, alerte à la création du budget
- **Être inférieure** → épargne implicite, à afficher comme catégorie "Épargne non allouée"
- **Être égale** → situation cible

Le moteur doit calculer `totalAllocated vs totalIncome` et signaler l'écart dès la phase de planification.

#### Question 4 — Dépenses non catégorisées

Inévitables. Ne pas les ignorer : elles faussent le calcul global. Solution : une catégorie système `__UNBUDGETED__` créée automatiquement, visible distinctement dans le rapport car elle représente des fuites non anticipées.

### La complexité Mobile Money (pour V2)

Les SMS Orange Money et MTN Mobile Money au Cameroun contiennent systématiquement : montant, référence, solde après opération, type d'opération.

Pièges à anticiper :
- Le format SMS change sans préavis (Orange l'a modifié 3 fois en 3 ans)
- Un "retrait agent" est ambigu : frais (dépense) + liquidité qui va être dépensée en cash et jamais capturée
- La direction du flux doit être déduite du type d'opération, pas du montant

**Architecture recommandée pour V2** : parser déclaratif versionné (objet de config JSON, pas un regex hardcodé), stocké dans KV, updateable sans redéployer le Worker.

---

## 4. Stack technique — Choix définitifs

### Vue d'ensemble

| Couche | Technologie | Version | Alternative rejetée | Raison du rejet |
|--------|-------------|---------|---------------------|-----------------|
| Framework | Next.js | 15 | Remix | Écosystème plus large |
| UI Style | Tailwind | v4 | v3 | Config zéro en v4 |
| État client | Zustand | 5 | Redux, Context | Boilerplate injustifié |
| Server state | TanStack Query | v5 | SWR | Optimistic updates natif |
| Charts | Recharts | 2 | D3, Chart.js | React-natif, simple |
| API | **Hono.js** | 4 | Express, Fastify | Node.js incompatible Workers |
| Validation | Zod | 3 | Yup, Joi | Standard de facto TS |
| **ORM** | **Drizzle ORM** | 0.40+ | **Prisma** | Voir note critique ci-dessous |
| Base de données | Cloudflare D1 | — | PlanetScale, Turso | Intégration native CF |
| Cache/Sessions | Workers KV | — | Redis | Intégré, pas de coût |
| ML/LLM | **Workers AI** | — | OpenAI, Anthropic API | Gratuit, latence locale |
| Stats | simple-statistics | 7 | ml-js | Plus légère |
| Lint + Format | **Biome** | 1 | ESLint + Prettier | 10x plus rapide, zéro config |
| Tests | Vitest + Miniflare | latest | Jest | Miniflare simule Workers |
| Monorepo | pnpm + Turborepo | latest | npm workspaces | Cache build distribué |
| CI/CD | GitHub Actions | — | — | Natif wrangler |

### Note critique — Pourquoi pas Prisma

Prisma sur D1 a trois problèmes bloquants en production :

1. **Bundle size** : Prisma Client fait ~2MB une fois bundlé. Un Worker a une limite de 1MB (plan gratuit) ou 10MB (Workers Paid). Le cold start avec 2MB de bundle est mesurable.
2. **Driver adapter instable** : `@prisma/adapter-d1` est en `previewFeatures`. Les migrations Prisma (`prisma migrate deploy`) ne fonctionnent pas avec `wrangler d1 migrations apply` — workflow cassé en CI.
3. **Queries moins optimales** : Prisma génère du SQL générique, Drizzle génère du SQL SQLite optimisé et tu vois exactement ce qui part en base.

Drizzle sur D1 : bundle < 100kb, migrations en SQL brut compatibles wrangler, type-safety aussi forte que Prisma, et le schéma Drizzle **est** le schéma TypeScript.

### Note critique — Pourquoi Hono et pas Express

Express est une librairie Node.js. Cloudflare Workers n'est pas Node.js — c'est V8 Isolates avec les APIs Web Standard (Fetch, SubtleCrypto, etc.). Express utilise `http.IncomingMessage` qui n'existe pas dans un Worker.

Hono est construit sur le standard `Request/Response` du Web. Il tourne nativement sur Workers, Deno, Bun, et même Node.js. Son système de middlewares est identique à Express en surface, mais chaque handler reçoit un `Context` typé qui expose directement `c.env.DB`, `c.env.KV`, `c.env.AI` — tes bindings Cloudflare sans configuration supplémentaire.

### Note critique — Workers AI vs API externe

Workers AI est exécuté dans l'infrastructure Cloudflare, donc la requête ne sort pas du réseau Cloudflare. Pour un Worker à Douala, la latence vers un modèle Workers AI est la latence intra-Cloudflare (< 20ms) vs la latence vers api.openai.com depuis le Cameroun (200-400ms). Le modèle `@cf/meta/llama-3.1-8b-instruct` est gratuit jusqu'à 10 000 tokens neurons/jour — largement suffisant pour des analyses narratives à la demande.

---

## 5. Architecture — Vue d'ensemble

```
┌─────────────────────────────────────────────────────────────┐
│                    CLOUDFLARE EDGE                          │
│                                                             │
│  ┌──────────────────────┐    ┌──────────────────────────┐  │
│  │   Cloudflare Pages   │    │    Cloudflare Workers    │  │
│  │                      │    │                          │  │
│  │  Next.js 15          │───▶│  Hono.js API             │  │
│  │  App Router          │    │  ├── /auth/*              │  │
│  │  Edge Runtime        │    │  ├── /budgets/*           │  │
│  │                      │    │  ├── /transactions/*      │  │
│  │  ┌────────────────┐  │    │  ├── /reports/*           │  │
│  │  │ TanStack Query │  │    │  └── /ml/*               │  │
│  │  │ Zustand store  │  │    │                          │  │
│  │  │ Recharts       │  │    │  Middlewares :            │  │
│  │  └────────────────┘  │    │  ├── Auth (session KV)   │  │
│  └──────────────────────┘    │  ├── Rate limit           │  │
│                              │  └── Zod validation       │  │
│                              └──────────┬───────────────┘  │
│                                         │                   │
│              ┌──────────────────────────┼──────────────┐   │
│              │                          │              │   │
│              ▼                          ▼              ▼   │
│  ┌─────────────────┐    ┌──────────────────┐  ┌──────────┐│
│  │  Cloudflare D1  │    │   Workers KV     │  │Workers AI││
│  │                 │    │                  │  │          ││
│  │  Drizzle ORM    │    │  Sessions        │  │ LLaMA 3.1││
│  │  ├── users      │    │  Cache rapports  │  │ 8B Inst. ││
│  │  ├── categories │    │  Modèle KNN      │  │          ││
│  │  ├── budgets    │    │  Config parsers  │  │ Analyse  ││
│  │  ├── transactions    └──────────────────┘  │narrative ││
│  │  ├── incomes    │                          └──────────┘│
│  │  └── snapshots  │                                      │
│  └─────────────────┘                                      │
└─────────────────────────────────────────────────────────────┘
```

### Flux d'une saisie de transaction

```
1. User tape "5000 taxi" dans le quick-add
   ↓
2. TF-IDF suggère "Transport" (< 10ms, calcul client)
   ↓
3. User confirme → TanStack Query fait POST /transactions
   ↓
4. Optimistic update : Zustand ajoute la tx immédiatement
   Dashboard se met à jour AVANT la réponse serveur
   ↓
5. Worker valide (Zod) → Drizzle INSERT → D1
   ↓
6. Worker met à jour le modèle KNN dans KV
   (apprentissage incrémental : "taxi" → Transport)
   ↓
7. Worker retourne la transaction créée + nouveau rapport
   ↓
8. TanStack Query invalide le cache → re-fetch rapport
   Dashboard confirme l'état final
   
Latence perçue : < 100ms (optimistic update)
Latence réelle : 200-400ms (round-trip)
```

---

## 6. Schéma de données — Drizzle ORM + D1

### Pourquoi Drizzle et pas Prisma — rappel technique

```typescript
// Prisma : deux fichiers, deux vérités
// schema.prisma → génère → node_modules/.prisma/client
// Problème : le client généré est lourd, le workflow de migration est cassé sur D1

// Drizzle : un seul fichier TypeScript, une seule vérité
// schema.ts → c'est à la fois le schéma ET les types TypeScript
// Le SQL de migration est généré par drizzle-kit et exécuté par wrangler
```

### Schéma complet annoté

```typescript
// packages/shared/src/db/schema.ts
import {
  sqliteTable,
  text,
  integer,
  real,
  index,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core'
import { sql } from 'drizzle-orm'

// ─── HELPERS ──────────────────────────────────────────────────────────────────

// SQLite n'a pas de type UUID natif. On utilise TEXT avec CUID côté application.
// sql`(lower(hex(randomblob(16))))` génère un UUID v4 en SQLite pur si besoin.
const timestamp = (name: string) =>
  text(name).default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`)

// ─── USERS ────────────────────────────────────────────────────────────────────

export const users = sqliteTable('users', {
  id:           text('id').primaryKey(),
  // CUID généré côté application (librairie 'cuid2')
  // JAMAIS uuid() : pas d'extension UUID en SQLite/D1

  email:        text('email').notNull().unique(),

  passwordHash: text('password_hash').notNull(),
  // PBKDF2-SHA256 via SubtleCrypto (natif Workers)
  // Format : "pbkdf2:100000:salt_hex:hash_hex"
  // JAMAIS bcrypt : CPU-bound, explose le budget Workers (50ms max)

  totpSecret:   text('totp_secret'),
  // Chiffré AES-GCM avec la clé dans CF Secrets (env.TOTP_ENC_KEY)
  // Jamais en clair : si D1 est compromis, les 2FA restent protégés

  totpEnabled:  integer('totp_enabled', { mode: 'boolean' }).default(false),
  // Séparer l'existence du secret de son activation :
  // l'utilisateur peut initier l'enrollment sans l'avoir finalisé

  timezone:     text('timezone').default('Africa/Douala').notNull(),
  // CRITIQUE : "mois courant" et "jour actuel" dépendent du timezone
  // Tous les calculs de date doivent être faits en timezone user

  currency:     text('currency').default('XAF').notNull(),

  pushSubscription: text('push_subscription'),
  // JSON stringifié : {endpoint: string, keys: {p256dh, auth}}
  // Web Push API — pour les notifications futures (V2)

  telegramChatId: text('telegram_chat_id').unique(),
  // Chat ID Telegram (pas le username, il peut changer)
  // Liaison via token à usage unique lors de l'enrollment

  createdAt: timestamp('created_at').notNull(),
  updatedAt: timestamp('updated_at').notNull(),
})

// ─── SESSIONS ─────────────────────────────────────────────────────────────────

// Note : les sessions actives sont dans Workers KV pour la performance
// (lookup O(1) vs requête SQL à chaque request).
// Cette table sert d'audit log et de backup.
export const sessions = sqliteTable('sessions', {
  id:         text('id').primaryKey(),
  userId:     text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),

  tokenHash:  text('token_hash').notNull().unique(),
  // SHA-256 du token brut. Le token brut vit uniquement dans le cookie HttpOnly Secure.
  // Si D1 leak → les hashes sont inutilisables sans le token original.

  expiresAt:  text('expires_at').notNull(),
  lastSeenAt: timestamp('last_seen_at').notNull(),
  userAgent:  text('user_agent'),
  ipHash:     text('ip_hash'),
  // SHA-256(ip + SALT) pour conformité RGPD — l'IP brute n'est jamais stockée

  createdAt:  timestamp('created_at').notNull(),
}, (t) => ({
  userIdIdx:   index('sessions_user_id_idx').on(t.userId),
  expiresIdx:  index('sessions_expires_at_idx').on(t.expiresAt),
  // Index expiresAt pour le cleanup cron : DELETE WHERE expiresAt < now()
}))

// ─── CATEGORIES ───────────────────────────────────────────────────────────────

export const categories = sqliteTable('categories', {
  id:          text('id').primaryKey(),
  name:        text('name').notNull(),
  slug:        text('slug').notNull().unique(),
  // "alimentation", "transport" — pour les deep links et le KNN

  icon:        text('icon'),   // Nom d'icône Lucide : "shopping-cart", "car"
  color:       text('color'),  // Hex : "#FF6B6B"
  isRecurring: integer('is_recurring', { mode: 'boolean' }).default(false),
  isSystem:    integer('is_system', { mode: 'boolean' }).default(false),
  // Catégories système : non supprimables (ex: __UNBUDGETED__)
  sortOrder:   integer('sort_order').default(0),
  // Ordre dans le quick-add — optimisé pour mettre les catégories fréquentes en premier
})

// ─── BUDGETS ──────────────────────────────────────────────────────────────────

export const budgets = sqliteTable('budgets', {
  id:         text('id').primaryKey(),
  userId:     text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  categoryId: text('category_id').notNull().references(() => categories.id),

  month:      integer('month').notNull(), // 1–12
  year:       integer('year').notNull(),
  allocated:  real('allocated').notNull(), // Toujours positif, en devise user (XAF)

  rolloverEnabled: integer('rollover_enabled', { mode: 'boolean' }).default(false),
  rolloverAmount:  real('rollover_amount').default(0),
  // Calculé en début de mois : max(0, budget_précédent.allocated - spent_précédent)
  // Pas de report négatif — les dépassements ne s'accumulent pas

  // Budget effectif = allocated + rolloverAmount
  // C'est sur effectiveBudget que tous les calculs de burn rate s'appliquent

}, (t) => ({
  uniqueConstraint: uniqueIndex('budgets_unique').on(t.userId, t.categoryId, t.month, t.year),
  // Un seul budget par catégorie par mois par user — contrainte DB, pas applicative
  userMonthIdx:     index('budgets_user_month_idx').on(t.userId, t.year, t.month),
}))

// ─── TRANSACTIONS ─────────────────────────────────────────────────────────────

export const transactions = sqliteTable('transactions', {
  id:         text('id').primaryKey(),
  userId:     text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  categoryId: text('category_id').notNull().references(() => categories.id),

  amount:     real('amount').notNull(),
  // TOUJOURS positif — le type détermine le sens comptable
  // Jamais de montants négatifs : ça crée des bugs de calcul silencieux

  type:       text('type', { enum: ['EXPENSE', 'INCOME'] }).notNull(),
  // SQLite n'a pas d'ENUM : Drizzle génère un CHECK constraint

  label:      text('label').notNull(),
  note:       text('note'),

  date: text('date').notNull().default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
  // Stocké en UTC ISO 8601. Toujours.
  // L'affichage et le groupement par mois se font après conversion en timezone user.
  // Ne jamais stocker une date locale dans SQLite — source de bugs timezone.

  source: text('source', {
    enum: ['MANUAL', 'TELEGRAM', 'MOBILE_MONEY_ORANGE', 'MOBILE_MONEY_MTN', 'RECURRING']
  }).default('MANUAL').notNull(),

  rawPayload: text('raw_payload'),
  // Payload brut du SMS ou message Telegram pour reparse si le parser évolue.
  // Principe : les données brutes sont immuables, leur interprétation peut changer.

  // ── Politique d'immutabilité ──────────────────────────────────────────────
  // Pas de DELETE sur les transactions. On "void" (annule) en créant une entrée inverse.
  // Raison : audit trail complet, pas de modification silencieuse de l'historique.
  isVoid:     integer('is_void', { mode: 'boolean' }).default(false),
  voidedAt:   text('voided_at'),
  voidReason: text('void_reason'),

  linkedTransactionId: text('linked_transaction_id'),
  // Self-reference logique (pas de FK pour éviter les cycles) :
  // une transaction corrective pointe vers la transaction qu'elle annule.

  createdAt: timestamp('created_at').notNull(),

}, (t) => ({
  userDateIdx:     index('tx_user_date_idx').on(t.userId, t.date),
  userCategoryIdx: index('tx_user_category_idx').on(t.userId, t.categoryId, t.date),
  userVoidIdx:     index('tx_user_void_idx').on(t.userId, t.isVoid, t.date),
  // Index composite userId+isVoid+date : la requête la plus fréquente est
  // "toutes les tx non-voidées de ce mois pour cet user"
}))

// ─── INCOMES ──────────────────────────────────────────────────────────────────

export const incomes = sqliteTable('incomes', {
  id:     text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),

  amount: real('amount').notNull(),
  label:  text('label').notNull(), // "Salaire Mars 2025", "Freelance client X"
  month:  integer('month').notNull(),
  year:   integer('year').notNull(),
  date:   timestamp('date').notNull(),

  isRecurring:  integer('is_recurring', { mode: 'boolean' }).default(false),
  recurringDay: integer('recurring_day'),
  // Jour du mois pour le revenu récurrent (ex: 28 pour fin de mois)
  // Si isRecurring=true, le cron de début de mois clone cet income automatiquement

}, (t) => ({
  userMonthIdx: index('incomes_user_month_idx').on(t.userId, t.year, t.month),
}))

// ─── HEALTH SNAPSHOTS ─────────────────────────────────────────────────────────

export const healthSnapshots = sqliteTable('health_snapshots', {
  id:          text('id').primaryKey(),
  userId:      text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  month:       integer('month').notNull(),
  year:        integer('year').notNull(),
  score:       real('score').notNull(),        // 0–100
  reportJson:  text('report_json').notNull(),  // FinancialHealthReport sérialisé
  computedAt:  timestamp('computed_at').notNull(),
  // Historique pour le graphe d'évolution du score.
  // Rétention : 12 mois max (cleanup annuel).

}, (t) => ({
  userMonthIdx:  index('snapshots_user_month_idx').on(t.userId, t.year, t.month),
  computedAtIdx: index('snapshots_computed_at_idx').on(t.computedAt),
}))

// ─── TYPES INFÉRÉS ────────────────────────────────────────────────────────────

// L'avantage de Drizzle : les types sont inférés directement du schéma.
// Un seul endroit de vérité, partagé entre Worker et Next.js via le package shared.

export type User        = typeof users.$inferSelect
export type NewUser     = typeof users.$inferInsert
export type Category    = typeof categories.$inferSelect
export type Budget      = typeof budgets.$inferSelect
export type NewBudget   = typeof budgets.$inferInsert
export type Transaction = typeof transactions.$inferSelect
export type NewTransaction = typeof transactions.$inferInsert
export type Income      = typeof incomes.$inferSelect
export type HealthSnapshot = typeof healthSnapshots.$inferSelect
```

### Migrations avec Drizzle Kit + Wrangler

```bash
# Générer le SQL de migration
pnpm drizzle-kit generate

# Appliquer en local (D1 local via wrangler)
wrangler d1 migrations apply budget-db --local

# Appliquer en production
wrangler d1 migrations apply budget-db --remote

# Différence avec Prisma :
# "prisma migrate deploy" ne fonctionne pas avec D1 — wrangler est requis.
# Drizzle génère du SQL standard que wrangler exécute directement.
```

---

## 7. Logique financière — Le moteur de calcul

### Types du rapport financier

```typescript
// packages/shared/src/financial-engine/types.ts

export type CategoryStatus = 'SAVE' | 'GOOD' | 'WATCH' | 'REDZONE' | 'BLOWN'
export type ScoreLabel     = 'EXCELLENT' | 'BON' | 'TENDU' | 'CRITIQUE' | 'DÉSASTRE'

export interface CategoryBurn {
  categoryId:      string
  name:            string
  icon:            string | null
  color:           string | null
  // Budget
  allocated:       number   // Budget planifié
  rollover:        number   // Report du mois précédent
  effectiveBudget: number   // allocated + rollover
  // Réel
  spent:           number   // Dépenses non-voidées du mois
  remaining:       number   // effectiveBudget - spent
  // Rythme
  burnRate:        number   // spent / effectiveBudget [0..N]
  expectedBurn:    number   // monthProgress (cadence théorique)
  drift:           number   // burnRate - expectedBurn
  // Projection
  projectedEOM:    number   // Projection fin de mois (linéaire)
  projectedSurplus: number  // effectiveBudget - projectedEOM
  // Journalier
  dailyAllowance:  number   // remaining / joursRestants
  // Statut
  status:          CategoryStatus
}

export interface FinancialHealthReport {
  generatedAt:  string  // ISO UTC
  userId:       string
  month:        number
  year:         number
  timezone:     string
  // Temps
  daysInMonth:     number
  currentDay:      number   // En timezone user
  daysLeft:        number
  monthProgress:   number   // currentDay / daysInMonth
  // Financier global
  totalIncome:       number
  totalAllocated:    number
  totalEffective:    number  // Avec rollovers
  totalSpent:        number
  totalRemaining:    number
  unbudgetedSpend:   number  // Dépenses hors budget défini
  savingsRate:       number  // (income - spent) / income
  // "Reste à vivre"
  dailyLivingBudget:  number  // totalRemaining / joursRestants
  projectedMonthEnd:  number  // Projection dépenses totales à fin de mois
  projectedSurplus:   number  // totalIncome - projectedMonthEnd
  // Score
  healthScore:  number     // 0–100
  scoreLabel:   ScoreLabel
  scoreDelta:   number | null  // vs mois précédent
  // Détails
  categories:   CategoryBurn[]
  warnings:     string[]    // Messages non-bloquants
}
```

### Algorithme principal

```typescript
// packages/shared/src/financial-engine/compute.ts

export async function computeHealthReport(
  userId: string,
  db: DrizzleD1,
  kv: KVNamespace,
  opts?: { forceRecompute?: boolean }
): Promise<FinancialHealthReport> {

  // ── 1. Cache KV (TTL adaptatif) ──────────────────────────────────────────
  const cacheKey = `health:${userId}:${yyyymm()}`
  if (!opts?.forceRecompute) {
    const cached = await kv.get(cacheKey, 'json')
    if (cached) return cached as FinancialHealthReport
  }

  // ── 2. Date en timezone user ──────────────────────────────────────────────
  const user = await db.select().from(users).where(eq(users.id, userId)).get()
  const { month, year, day, daysInMonth } = toUserDate(new Date(), user.timezone)
  const daysLeft = Math.max(1, daysInMonth - day + 1)
  const monthProgress = (day - 1) / daysInMonth
  // day - 1 : le 1er matin = 0% du mois consommé, pas 1/30

  // ── 3. Fetch parallèle (un seul aller-retour D1) ─────────────────────────
  const [budgetRows, txRows, incomeRows, prevSnapshot] = await Promise.all([
    db.select().from(budgets)
      .innerJoin(categories, eq(budgets.categoryId, categories.id))
      .where(and(eq(budgets.userId, userId), eq(budgets.month, month), eq(budgets.year, year))),

    db.select({ categoryId: transactions.categoryId, amount: transactions.amount, type: transactions.type })
      .from(transactions)
      .where(and(
        eq(transactions.userId, userId),
        eq(transactions.isVoid, false),
        gte(transactions.date, startOfMonth(year, month)),
        lt(transactions.date, endOfMonth(year, month))
      )),

    db.select().from(incomes)
      .where(and(eq(incomes.userId, userId), eq(incomes.month, month), eq(incomes.year, year))),

    db.select().from(healthSnapshots)
      .where(and(eq(healthSnapshots.userId, userId), eq(healthSnapshots.month, prevMonthNum(month)), eq(healthSnapshots.year, prevYearNum(month, year))))
      .orderBy(desc(healthSnapshots.computedAt))
      .limit(1)
      .get()
  ])

  // ── 4. Agrégation par catégorie ───────────────────────────────────────────
  const spentMap = new Map<string, number>()
  let unbudgetedSpend = 0
  const budgetedIds = new Set(budgetRows.map(b => b.budgets.categoryId))

  for (const tx of txRows) {
    if (tx.type === 'EXPENSE') {
      spentMap.set(tx.categoryId, (spentMap.get(tx.categoryId) ?? 0) + tx.amount)
      if (!budgetedIds.has(tx.categoryId)) {
        unbudgetedSpend += tx.amount
      }
    }
  }

  const totalIncome = incomeRows.reduce((s, i) => s + i.amount, 0)
  let totalAllocated = 0
  let totalEffective = 0
  let totalSpent = 0

  // ── 5. Calcul par catégorie ───────────────────────────────────────────────
  const categoryBurns: CategoryBurn[] = budgetRows.map(({ budgets: b, categories: cat }) => {
    const rollover = b.rolloverEnabled ? (b.rolloverAmount ?? 0) : 0
    const effectiveBudget = b.allocated + rollover
    const spent = spentMap.get(b.categoryId) ?? 0
    const remaining = effectiveBudget - spent
    const burnRate = effectiveBudget > 0 ? spent / effectiveBudget : 0
    const drift = burnRate - monthProgress

    // Projection linéaire — uniquement fiable après 5% du mois
    const projectedEOM = monthProgress > 0.05 ? spent / monthProgress : spent
    const projectedSurplus = effectiveBudget - projectedEOM
    const dailyAllowance = daysLeft > 0 ? remaining / daysLeft : 0

    // Statut — ordre important : du plus grave au moins grave
    let status: CategoryStatus
    if (burnRate >= 1.0) {
      status = 'BLOWN'
    } else if (projectedEOM > effectiveBudget * 1.05) {
      status = 'REDZONE'
    } else if (drift > 0.20) {
      status = 'WATCH'
    } else if (drift > 0.10) {
      status = 'WATCH'  // Niveau bas
    } else if (drift < -0.10) {
      status = 'SAVE'
    } else {
      status = 'GOOD'
    }

    totalAllocated += b.allocated
    totalEffective += effectiveBudget
    totalSpent += spent

    return {
      categoryId: b.categoryId, name: cat.name, icon: cat.icon, color: cat.color,
      allocated: b.allocated, rollover, effectiveBudget,
      spent, remaining, burnRate, expectedBurn: monthProgress,
      drift, projectedEOM, projectedSurplus, dailyAllowance, status,
    }
  })

  totalSpent += unbudgetedSpend
  const totalRemaining = totalEffective - totalSpent
  const dailyLivingBudget = daysLeft > 0 ? totalRemaining / daysLeft : 0
  const projectedMonthEnd = monthProgress > 0.05 ? totalSpent / monthProgress : totalSpent
  const projectedSurplus = totalIncome - projectedMonthEnd
  const savingsRate = totalIncome > 0 ? (totalIncome - totalSpent) / totalIncome : 0

  // ── 6. Score global ───────────────────────────────────────────────────────
  const healthScore = computeScore(categoryBurns, { monthProgress, totalEffective, totalSpent, savingsRate })
  const scoreLabel: ScoreLabel =
    healthScore >= 85 ? 'EXCELLENT' :
    healthScore >= 70 ? 'BON' :
    healthScore >= 50 ? 'TENDU' :
    healthScore >= 30 ? 'CRITIQUE' : 'DÉSASTRE'

  const scoreDelta = prevSnapshot
    ? healthScore - (JSON.parse(prevSnapshot.reportJson) as FinancialHealthReport).healthScore
    : null

  // ── 7. Warnings ───────────────────────────────────────────────────────────
  const warnings: string[] = []
  if (totalAllocated > totalIncome * 1.05) {
    warnings.push(`Budgets planifiés (${fmt(totalAllocated)}) dépassent le revenu déclaré (${fmt(totalIncome)})`)
  }
  if (dailyLivingBudget < 0) {
    warnings.push(`Reste à vivre négatif : ${fmt(dailyLivingBudget)}/jour`)
  }
  if (unbudgetedSpend > 0) {
    warnings.push(`${fmt(unbudgetedSpend)} dépensés hors catégories budgétées`)
  }

  const report: FinancialHealthReport = {
    generatedAt: new Date().toISOString(), userId, month, year, timezone: user.timezone,
    daysInMonth, currentDay: day, daysLeft, monthProgress,
    totalIncome, totalAllocated, totalEffective, totalSpent, totalRemaining,
    unbudgetedSpend, savingsRate, dailyLivingBudget, projectedMonthEnd, projectedSurplus,
    healthScore, scoreLabel, scoreDelta,
    categories: categoryBurns, warnings,
  }

  // ── 8. Cache KV (TTL adaptatif) ──────────────────────────────────────────
  // Plus on est en fin de mois, plus les données sont stables → TTL plus long
  const ttl = monthProgress > 0.8 ? 300 : 60  // secondes
  await kv.put(cacheKey, JSON.stringify(report), { expirationTtl: ttl })

  return report
}

// ── Calcul du score (0–100) ────────────────────────────────────────────────

function computeScore(
  categories: CategoryBurn[],
  ctx: { monthProgress: number; totalEffective: number; totalSpent: number; savingsRate: number }
): number {
  let score = 100

  for (const cat of categories) {
    // Pénalité forte : budget dépassé
    if (cat.status === 'BLOWN') score -= 20
    // Pénalité moyenne : trajectoire de dépassement
    else if (cat.status === 'REDZONE') score -= 12
    // Pénalité légère : en avance sur la cadence
    else if (cat.drift > 0.20) score -= 6
    else if (cat.drift > 0.10) score -= 2
    // Bonus pour les SAVE (encourage la bonne gestion)
    else if (cat.status === 'SAVE') score += 2
  }

  // Pénalité sur le taux d'épargne
  if (ctx.savingsRate < 0) score -= 15     // Dépense plus que le revenu
  else if (ctx.savingsRate < 0.05) score -= 5  // Moins de 5% d'épargne

  // Pénalité globale si trajectoire générale dépasse le budget
  const globalBurnRate = ctx.totalEffective > 0 ? ctx.totalSpent / ctx.totalEffective : 0
  if (globalBurnRate > ctx.monthProgress + 0.25) score -= 10

  return Math.max(0, Math.min(100, score))
}
```

### Note sur la précision des projections

La projection linéaire a une précision variable selon le moment du mois :

| Jour du mois | Précision projection | Comportement recommandé |
|:---:|:---:|---|
| 1–3 | Très faible | Afficher "données insuffisantes" |
| 4–7 | Faible | Afficher avec avertissement |
| 8–15 | Moyenne | Afficher normalement |
| 16–25 | Bonne | Afficher avec confiance |
| 26–30 | Très bonne | Trajectoire quasi-certaine |

La projection doit communiquer son niveau de confiance, pas juste un chiffre sec. "À ce rythme" + date du mois = contexte suffisant pour que l'utilisateur juge lui-même la fiabilité.

---

## 8. Intelligence — ML réaliste et actionnable

### Trois niveaux d'implémentation par ordre d'effort

#### Niveau 1 — Statistiques (disponible dès le mois 1)

Pas de ML, mais présenté comme de l'intelligence. Ce que 80% des "features IA" des fintechs font réellement :

- **Reste à vivre pondéré** : `remaining / (joursRestants * facteursJoursRestants)` où les facteurs sont calculés depuis l'historique des dépenses par jour de la semaine
- **Détection de pics** : comparaison dépenses journalières vs moyenne mobile sur 7 jours
- **Taux de burn journalier** : moyenne glissante des 7 derniers jours, plus stable que le calcul instantané

#### Niveau 2 — KNN pour la catégorisation (disponible dès le mois 2)

Le cas d'usage ML le plus immédiatement utile.

```typescript
// packages/shared/src/ml/categorizer.ts

interface CategoryVector {
  categoryId: string
  terms: Record<string, number>  // TF-IDF weights par terme
  count: number                   // Nombre d'exemples d'entraînement
}

interface KNNModel {
  version: number
  vectors: CategoryVector[]
  updatedAt: string
}

// Clé KV : "knn-model:userId"

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')  // Supprimer accents
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(t => t.length > 1)
}

export function tfidf(terms: string[], corpus: string[][]): Record<string, number> {
  const tf: Record<string, number> = {}
  for (const term of terms) {
    tf[term] = (tf[term] ?? 0) + 1 / terms.length
  }
  const result: Record<string, number> = {}
  for (const [term, freq] of Object.entries(tf)) {
    const df = corpus.filter(doc => doc.includes(term)).length
    const idf = Math.log((corpus.length + 1) / (df + 1))
    result[term] = freq * idf
  }
  return result
}

export function cosineSimilarity(a: Record<string, number>, b: Record<string, number>): number {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)])
  let dot = 0, magA = 0, magB = 0
  for (const k of keys) {
    dot += (a[k] ?? 0) * (b[k] ?? 0)
    magA += (a[k] ?? 0) ** 2
    magB += (b[k] ?? 0) ** 2
  }
  return magA && magB ? dot / (Math.sqrt(magA) * Math.sqrt(magB)) : 0
}

export function predict(label: string, model: KNNModel, K = 3): string | null {
  if (model.vectors.length === 0) return null
  const terms = tokenize(label)
  const query = tfidf(terms, model.vectors.map(v => Object.keys(v.terms)))

  const scores = model.vectors
    .map(v => ({ categoryId: v.categoryId, sim: cosineSimilarity(query, v.terms) }))
    .sort((a, b) => b.sim - a.sim)
    .slice(0, K)

  if (scores[0].sim < 0.1) return null  // Seuil de confiance minimum

  // Vote majoritaire pondéré par similarité
  const votes: Record<string, number> = {}
  for (const s of scores) {
    votes[s.categoryId] = (votes[s.categoryId] ?? 0) + s.sim
  }
  return Object.entries(votes).sort((a, b) => b[1] - a[1])[0][0]
}

export function learn(
  model: KNNModel,
  label: string,
  categoryId: string
): KNNModel {
  const terms = tokenize(label)
  const corpus = model.vectors.map(v => Object.keys(v.terms))
  const vector = tfidf(terms, corpus)

  const existing = model.vectors.find(v => v.categoryId === categoryId)
  if (existing) {
    // Moyenne pondérée avec le vecteur existant (apprentissage incrémental)
    for (const [term, weight] of Object.entries(vector)) {
      existing.terms[term] = ((existing.terms[term] ?? 0) * existing.count + weight) / (existing.count + 1)
    }
    existing.count++
  } else {
    model.vectors.push({ categoryId, terms: vector, count: 1 })
  }

  return { ...model, updatedAt: new Date().toISOString() }
}
```

#### Niveau 3 — Workers AI pour l'analyse narrative (disponible immédiatement, utile après 1 mois)

```typescript
// apps/worker/src/routes/ml.ts

app.post('/ml/analyze', authMiddleware, async (c) => {
  const report = await computeHealthReport(userId, db, c.env.KV)

  const prompt = buildAnalysisPrompt(report)
  // Exemple de prompt structuré :
  // "Tu es un analyste financier personnel.
  //  Mois : Mars 2025 (15/31 jours écoulés)
  //  Revenu : 450 000 XAF
  //  Dépenses : 280 000 XAF (62% du budget, objectif 50% à ce stade)
  //  Catégories en REDZONE : Transport (+35% vs rythme attendu)
  //  Catégories en SAVE : Alimentation (-12% vs rythme attendu)
  //  Donne une analyse en 3 phrases max, concrète et sans jargon."

  const response = await c.env.AI.run('@cf/meta/llama-3.1-8b-instruct', {
    messages: [{ role: 'user', content: prompt }],
    max_tokens: 200,
  })

  return c.json({ analysis: response.response })
})
```

### Ce qui ne marchera pas — Liste définitive

| Technique | Pourquoi ça ne marche pas |
|-----------|---------------------------|
| LSTM / Transformer custom | Nécessite des années de données |
| Détection d'anomalies non supervisée | Tout est "anomalie" les 3 premiers mois |
| Clustering comportemental (K-Means) | Utile seulement après 6+ mois |
| Classification NLP custom entraîné | Volume de données insuffisant |
| Scoring de crédit / risk assessment | Pas assez de features, pas assez de données |

---

## 9. Sécurité — Ce qui ne peut pas attendre

### Authentification

```
Cookie HttpOnly + Secure + SameSite=Strict
  → token aléatoire 32 bytes (crypto.getRandomValues)
  → SHA-256 du token stocké dans KV (sessions actives)
  → SHA-256 du token stocké dans D1 (audit log)

Mot de passe : PBKDF2-SHA256, 100 000 iterations, sel 32 bytes
  → Via SubtleCrypto.deriveKey (natif Workers, async, non-bloquant)
  → Format stocké : "pbkdf2:100000:{salt_hex}:{hash_hex}"

TOTP : RFC 6238, fenêtre ±1 step (30 secondes)
  → Secret chiffré AES-256-GCM avec clé dans CF Secrets
  → QR code généré côté serveur, jamais côté client
```

### Sécurité Hono Middleware Stack

```typescript
// apps/worker/src/middleware/index.ts

// Ordre des middlewares — l'ordre est critique

app.use('*', rateLimitMiddleware)     // 1. Rate limit avant tout (60 req/min par IP)
app.use('*', securityHeadersMiddleware) // 2. Headers de sécurité
app.use('/api/*', authMiddleware)     // 3. Auth sur toutes les routes API
app.use('/api/*', csrfMiddleware)     // 4. CSRF sur les mutations

// Rate limiting via Workers KV (pas de dépendance externe)
// Clé : `rate:${ipHash}:${Math.floor(Date.now() / 60000)}`
// Valeur : compteur, TTL 120 secondes
// Seuil : 60 requêtes/minute → 429 Too Many Requests
```

### Sécurité du Webhook Telegram (V2)

```
1. Chaque message entrant → vérifier chat_id === user.telegramChatId
2. Valider le hash HMAC-SHA256 avec le token du bot (header X-Telegram-Bot-Api-Secret-Token)
3. Si les deux checks échouent → 200 OK silencieux (ne pas signaler au bot que c'est rejeté)
4. Enrollment : token à usage unique (UUID v4), expire après 10 minutes
```

---

## 10. Structure du monorepo

```
budget-antiDerive/
├── apps/
│   ├── web/                          # Next.js 15
│   │   ├── app/
│   │   │   ├── (auth)/
│   │   │   │   ├── login/page.tsx
│   │   │   │   └── totp/page.tsx
│   │   │   ├── (dashboard)/
│   │   │   │   ├── layout.tsx        # Shell avec navigation
│   │   │   │   ├── page.tsx          # Dashboard principal
│   │   │   │   ├── categories/page.tsx
│   │   │   │   └── history/page.tsx
│   │   │   └── api/                  # Route handlers Next.js (edge runtime)
│   │   ├── components/
│   │   │   ├── ui/                   # Primitives (Radix UI wrappés)
│   │   │   ├── dashboard/
│   │   │   │   ├── BudgetCard.tsx    # Carte catégorie avec statut
│   │   │   │   ├── QuickAdd.tsx      # Formulaire saisie rapide
│   │   │   │   ├── HealthScore.tsx   # Score global
│   │   │   │   └── DailyBudget.tsx   # Reste à vivre
│   │   │   └── charts/
│   │   │       ├── BurnChart.tsx     # Courbe de consommation
│   │   │       └── CategoryBar.tsx   # Barres par catégorie
│   │   ├── stores/
│   │   │   ├── transactionStore.ts   # Zustand : état optimistic
│   │   │   └── reportStore.ts        # Zustand : rapport courant
│   │   ├── hooks/
│   │   │   ├── useReport.ts          # TanStack Query : GET /reports/current
│   │   │   └── useTransactions.ts    # TanStack Query : mutations
│   │   └── wrangler.toml             # Config Cloudflare Pages
│   │
│   └── worker/                       # Hono.js Cloudflare Workers
│       ├── src/
│       │   ├── index.ts              # Entry point, bindings, routes
│       │   ├── routes/
│       │   │   ├── auth.ts           # Login, logout, TOTP
│       │   │   ├── budgets.ts        # CRUD budgets
│       │   │   ├── transactions.ts   # CRUD transactions
│       │   │   ├── reports.ts        # GET rapport courant/historique
│       │   │   └── ml.ts             # Analyse narrative, predict catégorie
│       │   └── middleware/
│       │       ├── auth.ts           # Session KV check
│       │       ├── rateLimit.ts      # KV-based rate limiting
│       │       └── csrf.ts           # Double submit cookie pattern
│       └── wrangler.toml
│
├── packages/
│   ├── shared/                       # Partagé entre web et worker
│   │   └── src/
│   │       ├── db/
│   │       │   ├── schema.ts         # Drizzle schema (source de vérité)
│   │       │   └── migrations/       # SQL générés par drizzle-kit
│   │       ├── financial-engine/
│   │       │   ├── compute.ts        # computeHealthReport()
│   │       │   ├── score.ts          # computeScore()
│   │       │   └── types.ts          # FinancialHealthReport, CategoryBurn, etc.
│   │       ├── ml/
│   │       │   ├── categorizer.ts    # KNN + TF-IDF
│   │       │   └── stats.ts          # Projections, moyennes pondérées
│   │       └── validation/
│   │           └── schemas.ts        # Schémas Zod partagés
│   │
│   └── tsconfig/                     # TypeScript config base partagée
│       └── base.json
│
├── .github/
│   └── workflows/
│       └── deploy.yml                # CI/CD : lint → test → deploy
├── biome.json                        # Lint + format config
├── turbo.json                        # Turborepo pipeline
└── pnpm-workspace.yaml
```

### Pipeline CI/CD

```yaml
# .github/workflows/deploy.yml
name: Deploy

on:
  push:
    branches: [main]

jobs:
  quality:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v3
      - run: pnpm install
      - run: pnpm biome check .          # Lint + format en une commande
      - run: pnpm turbo test             # Vitest (avec cache Turborepo)
      - run: pnpm turbo type-check       # tsc --noEmit

  deploy-worker:
    needs: quality
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v3
      - run: pnpm install
      - run: pnpm --filter worker build
      # Migrations D1 d'abord, déploiement ensuite
      - run: npx wrangler d1 migrations apply budget-db --remote
        env:
          CLOUDFLARE_API_TOKEN: ${{ secrets.CF_API_TOKEN }}
      - run: npx wrangler deploy
        working-directory: apps/worker
        env:
          CLOUDFLARE_API_TOKEN: ${{ secrets.CF_API_TOKEN }}

  deploy-web:
    needs: deploy-worker
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v3
      - run: pnpm install
      - run: pnpm --filter web build
      - run: npx wrangler pages deploy .vercel/output/static
        working-directory: apps/web
        env:
          CLOUDFLARE_API_TOKEN: ${{ secrets.CF_API_TOKEN }}
```

---

## 11. Roadmap V1 → V3

### V1 — Le cockpit réactif (4–6 semaines)

**Objectif** : une interface utilisable quotidiennement, saisie en < 5 secondes, dashboard qui recalcule instantanément.

**Features incluses** :
- Authentification (email + mot de passe + TOTP)
- CRUD catégories et budgets mensuels
- Saisie rapide de transaction avec suggestion de catégorie (KNN niveau 0 : dernier utilisé)
- Dashboard réactif : reste à vivre + statuts colorés + projection
- PWA installable sur mobile

**Features explicitement exclues de V1** :
- Comparaison multi-mois (pas encore de données)
- KNN ML (pas encore de données)
- Telegram Bot
- Workers AI analyse narrative
- Rollover automatique

### V2 — L'apprentissage (mois 2–3)

**Déclencheur** : 2 mois de données propres.

**Features ajoutées** :
- KNN catégorisation automatique (entraîné sur l'historique V1)
- Vue comparative 2–3 mois
- Score de santé avec delta vs mois précédent
- Workers AI analyse narrative à la demande
- Rollover configurable par catégorie
- Histogramme des patterns temporels (quel jour tu dépenses le plus)

### V3 — L'intelligence (mois 5–6)

**Déclencheur** : 5–6 mois de données, comportement de saisie installé.

**Features ajoutées** :
- Clustering de "types de mois" (K-Means sur 6 mois d'historique)
- Projection pondérée par les patterns temporels personnels
- Telegram Bot pour saisie alternative
- Parsing SMS Mobile Money Orange/MTN (parser versionné)
- Export CSV/JSON de l'historique

---

## 12. Décisions à prendre avant la première ligne

Ces cinq décisions impactent tout le reste. Les trancher maintenant, par écrit, évite les refactors douloureux.

**Décision 1 — Runtime Next.js**
- Option A : `@cloudflare/next-on-pages` (full edge, toutes les routes en edge runtime)
- Option B : Static export Next.js + Workers API séparés (plus simple, moins intégré)
- **Recommandation** : Option A si tu veux les Server Components, Option B si tu veux la séparation de responsabilités claire

**Décision 2 — Politique de rollover**
- Option A : Pas de rollover (chaque mois repart de zéro)
- Option B : Rollover positif configurable par catégorie
- **Recommandation** : Option B — la col `rolloverEnabled` dans le schéma est déjà prévue

**Décision 3 — Politique d'immutabilité des transactions**
- Option A : DELETE autorisé (simple)
- Option B : Void uniquement, pas de suppression (audit trail)
- **Recommandation** : Option B dès le départ — impossible à migrer proprement après coup

**Décision 4 — Scope V1 strict**
- Trancher la liste exacte des features V1 et s'y tenir
- Le scope creep est la cause principale d'abandon des projets personnels
- **Règle** : si ce n'est pas dans la liste V1 ci-dessus, ça va dans le backlog

**Décision 5 — Devise et localisation**
- XAF uniquement ou multi-devise dès le départ ?
- **Recommandation** : XAF uniquement en V1. La col `currency` est dans le schéma User pour V2.

---

## Références et ressources

| Technologie | Documentation |
|-------------|--------------|
| Hono.js | https://hono.dev/docs |
| Drizzle ORM + D1 | https://orm.drizzle.team/docs/get-started-sqlite |
| Cloudflare Workers | https://developers.cloudflare.com/workers |
| Workers AI | https://developers.cloudflare.com/workers-ai |
| Next.js on Cloudflare | https://developers.cloudflare.com/pages/framework-guides/nextjs |
| Wrangler D1 Migrations | https://developers.cloudflare.com/d1/reference/migrations |
| Web Crypto API | https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto |
| otpauth (TOTP) | https://github.com/hectorm/otpauth |
| simple-statistics | https://simplestatistics.org |
| Biome | https://biomejs.dev |
| Turborepo | https://turbo.build/repo |

---

*Document généré lors de la phase de conception. Dernière mise à jour : avant la première ligne de code.*
