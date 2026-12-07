// Best scores on this device: a TinyBase table of finished games. Pure
// helpers take the rows so they can be tested without a store.

export interface ScoreRow {
  score: number
  level: number
  /** ISO date the game ended. */
  at: string
}

export const SCORES_TABLE = 'scores'
/** How many games the table keeps. */
export const KEEP = 10

type Rows = Record<string, Record<string, unknown>>

function isScoreRow(r: Record<string, unknown>): r is Record<string, unknown> & ScoreRow {
  return typeof r.score === 'number' && typeof r.level === 'number' && typeof r.at === 'string'
}

/** Highest first; ties go to the earlier game. */
export function ranked(rows: Rows): Array<ScoreRow & { id: string }> {
  return Object.entries(rows)
    .filter(([, r]) => isScoreRow(r))
    .map(([id, r]) => ({ id, score: r.score as number, level: r.level as number, at: r.at as string }))
    .sort((a, b) => b.score - a.score || a.at.localeCompare(b.at))
}

/** Where a new score would land (1 = best), or null if it wouldn't make the table. */
export function placeFor(rows: Rows, score: number): number | null {
  if (score <= 0) return null
  const list = ranked(rows)
  const place = list.filter((r) => r.score >= score).length + 1
  return place <= KEEP ? place : null
}

/** The ids to drop so the table keeps only its best KEEP games. */
export function overflow(rows: Rows): string[] {
  return ranked(rows).slice(KEEP).map((r) => r.id)
}
