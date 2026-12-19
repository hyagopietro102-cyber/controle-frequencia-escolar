import type { HubData } from './hub'
import type { Period } from './schedule'

export const STATUS = ['Seguro', 'Atenção', 'Risco'] as const
export type Status = typeof STATUS[number]
export type Theme = 'dark' | 'light' | 'system'
export interface Rules { totalAulasAno: number; minimoPercentual: number; aulasPorDia: number }
export interface Student { id: string; nome: string; totalAulasAno?: number }
export interface Absence { id: string; alunoId: string; data: string; aulas: number; detalhe: string; abonada: boolean; periodos?: Period[] }
export interface Book {
  versao: 1 | 2; hub?: HubData; turma: string; regras: Rules; alunos: Student[]; faltas: Absence[]
}
export const DEFAULT_RULES: Rules = { totalAulasAno: 1250, minimoPercentual: 75, aulasPorDia: 6 }
export const DIAS_POR_SEMANA = 5

export function calculateAttendance({ totalAulasAno, minimoPercentual, aulasPorDia }: Readonly<Rules>, totalFaltas: number) {
  const percentualFrequencia = ((totalAulasAno - totalFaltas) / totalAulasAno) * 100
  const bruto = totalAulasAno * (1 - minimoPercentual / 100)
  const arredondado = Math.round(bruto)
  // Evita perder uma aula quando o resultado matemático inteiro chega como n - 0.000… .
  const limiteMaximoFaltas = Math.floor(Math.abs(bruto - arredondado) < 1e-9 ? arredondado : bruto)
  const faltasRestantes = limiteMaximoFaltas - totalFaltas
  const diasRestantes = Math.floor(faltasRestantes / aulasPorDia)
  const status: Status = percentualFrequencia + 1e-9 < minimoPercentual ? 'Risco'
    : percentualFrequencia + 1e-9 < 82 ? 'Atenção' : 'Seguro'
  return { totalFaltas, percentualFrequencia, limiteMaximoFaltas, faltasRestantes, diasRestantes, status }
}

export function studentRows(book: Readonly<Book>) {
  const totals = new Map<string, number>()
  for (const entry of book.faltas) {
    if (!entry.abonada) totals.set(entry.alunoId, (totals.get(entry.alunoId) ?? 0) + entry.aulas)
  }
  return book.alunos.map(aluno => {
    const regras = { ...book.regras, totalAulasAno: aluno.totalAulasAno ?? book.regras.totalAulasAno }
    return { ...aluno, regras, ...calculateAttendance(regras, totals.get(aluno.id) ?? 0) }
  })
}
export type StudentRow = ReturnType<typeof studentRows>[number]

export function classSummary(rows: readonly Pick<StudentRow, 'percentualFrequencia' | 'status'>[]) {
  if (!rows.length) return null
  const ordered = rows.map(row => row.percentualFrequencia).sort((a,b) => a - b)
  const middle = Math.floor(ordered.length / 2)
  const mediana = ordered.length % 2 ? ordered[middle] : (ordered[middle - 1] + ordered[middle]) / 2
  return { media: ordered.reduce((a,b) => a + b, 0) / ordered.length, mediana,
    menor: ordered[0], maior: ordered[ordered.length - 1], risco: rows.filter(r => r.status === 'Risco').length }
}

export function makeSeed(): Book {
  return {
    versao: 1, turma: '205', regras: { ...DEFAULT_RULES },
    alunos: [
      { id: 'hyago', nome: 'Hyago' }, { id: 'ana', nome: 'Ana Martins' }, { id: 'bruno', nome: 'Bruno Costa' },
      { id: 'clara', nome: 'Clara Souza' }, { id: 'diego', nome: 'Diego Lima' },
    ],
    faltas: [180, 96, 244, 321, 138].map((aulas, i) => ({
      id: 'saldo-' + i, alunoId: ['hyago', 'ana', 'bruno', 'clara', 'diego'][i],
      data: '2026-11-10', aulas, abonada: false, detalhe: i ? 'Saldo inicial fictício' : 'Saldo inicial do boletim 2026',
    })),
  }
}

export function validateDailyAttendance(entries: readonly Absence[]) {
  const groups = new Map<string, { manual: boolean; slots: Set<number> }>()
  for (const entry of entries) {
    const key = JSON.stringify([entry.alunoId, entry.data])
    const group = groups.get(key) ?? { manual: false, slots: new Set<number>() }
    groups.set(key, group)
    if (!entry.periodos) {
      if (group.slots.size) throw new Error('Já há faltas pela grade nessa data. Edite o histórico para evitar dupla contagem.')
      group.manual = true
      continue
    }
    if (group.manual) throw new Error('Já há um lançamento manual nessa data. Edite o histórico para evitar dupla contagem.')
    for (const period of entry.periodos) {
      if (group.slots.has(period.numero)) throw new Error('Alguma das aulas selecionadas já foi lançada nessa data.')
      group.slots.add(period.numero)
    }
  }
}

export function subjectAbsences(entries: readonly Absence[]) {
  const subjects = new Map<string, { nome: string; aulas: number }>()
  for (const entry of entries) {
    if (entry.abonada) continue
    for (const period of entry.periodos ?? []) {
      const nome = period.disciplina || 'Sem disciplina definida'
      const key = nome.normalize('NFD').replace(/\p{M}/gu,'').trim().toLowerCase()
      const previous = subjects.get(key)
      subjects.set(key, { nome: previous?.nome ?? nome, aulas: (previous?.aulas ?? 0) + 1 })
    }
  }
  return [...subjects.values()].sort((a,b) => b.aulas - a.aulas || a.nome.localeCompare(b.nome, 'pt-BR'))
}
