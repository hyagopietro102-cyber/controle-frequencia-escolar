export type GradeScores = [number | null, number | null, number | null]
export type PeriodWeights = [number, number, number]
export type GradeSubject = { id: string; name: string; scores: GradeScores }
export type GradeBook = { target: number; weights: PeriodWeights; subjects: GradeSubject[] }

export const PERIOD_LABELS = ['1º Trimestre', '2º Trimestre', '3º Trimestre'] as const

export function emptyGrades(): GradeBook {
  return { target: 7, weights: [1, 1, 1], subjects: [] }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const isGrade = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 10
const isWeight = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0.01 && value <= 100

export function normalizeSubjectName(value: string): string {
  return value.trim().normalize('NFD').replace(/\p{M}+/gu, '').toLocaleLowerCase('pt-BR').replace(/\s+/g, ' ')
}

export function readGrades(value: unknown): GradeBook {
  if (!isRecord(value) || !isGrade(value.target) || !Array.isArray(value.weights) || value.weights.length !== 3 ||
    !Array.isArray(value.subjects) || value.subjects.length > 100) throw new Error('Boletim inválido.')
  const [w1, w2, w3] = value.weights
  if (!isWeight(w1) || !isWeight(w2) || !isWeight(w3)) throw new Error('Os pesos devem estar entre 0,01 e 100.')
  const ids = new Set<string>()
  const names = new Set<string>()
  const subjects = value.subjects.map((subject: unknown): GradeSubject => {
    if (!isRecord(subject) || typeof subject.id !== 'string' || !subject.id.trim() || subject.id.length > 100 ||
      typeof subject.name !== 'string' || !subject.name.trim() || subject.name.length > 100 ||
      !Array.isArray(subject.scores) || subject.scores.length !== 3) throw new Error('Disciplina inválida no boletim.')
    const [n1, n2, n3] = subject.scores
    if (![n1, n2, n3].every(score => score === null || isGrade(score))) throw new Error('As notas devem estar entre 0 e 10.')
    const normalized = normalizeSubjectName(subject.name)
    if (!normalized || ids.has(subject.id) || names.has(normalized)) throw new Error('Há disciplinas repetidas no boletim.')
    ids.add(subject.id)
    names.add(normalized)
    return { id: subject.id, name: subject.name.trim(), scores: [n1, n2, n3] }
  })
  return { target: value.target, weights: [w1, w2, w3], subjects }
}

export function summarizeGrade(scores: GradeScores, weights: PeriodWeights) {
  let count = 0
  let total = 0
  let usedWeight = 0
  for (const index of [0, 1, 2] as const) {
    const score = scores[index]
    if (score === null) continue
    count += 1
    total += score * weights[index]
    usedWeight += weights[index]
  }
  const average = count ? total / usedWeight : null
  return { count, average, final: count === 3 ? average : null }
}

export function simulateGrade(scores: GradeScores, overrides: GradeScores, weights: PeriodWeights, target: number) {
  const projected: GradeScores = [overrides[0] ?? scores[0], overrides[1] ?? scores[1], overrides[2] ?? scores[2]]
  const summary = summarizeGrade(projected, weights)
  const totalWeight = weights[0] + weights[1] + weights[2]
  let earned = 0
  let pendingWeight = 0
  for (const index of [0, 1, 2] as const) {
    const score = projected[index]
    if (score === null) pendingWeight += weights[index]
    else earned += score * weights[index]
  }
  const required = pendingWeight ? Math.max(0, (target * totalWeight - earned) / pendingWeight) : null
  return { projected, ...summary, required, possible: required === null || required <= 10 + 1e-9 }
}
