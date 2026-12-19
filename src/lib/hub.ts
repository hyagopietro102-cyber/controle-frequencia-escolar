import { defaultSchedule, parseSchedule, type SchoolSchedule } from './schedule'
import { emptyAgenda, readAgenda, type AgendaData } from './agenda'
import { readGrades, type GradeBook } from './grades'

export type HubData = {
  horario: SchoolSchedule
  agenda: AgendaData
  notas: Record<string, GradeBook>
}
export function defaultHub(): HubData {
  return { horario: defaultSchedule(), agenda: emptyAgenda(), notas: {} }
}
export function readHub(raw: unknown, students: ReadonlySet<string>): HubData {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Dados do Hub inválidos.')
  const x = raw as Record<string, unknown>
  if (!x.notas || typeof x.notas !== 'object' || Array.isArray(x.notas)) throw new Error('Boletim inválido no backup.')
  return {
    horario: parseSchedule(x.horario),
    agenda: readAgenda(x.agenda),
    notas: Object.fromEntries(Object.entries(x.notas).map(([id, value]) => {
      if (!students.has(id)) throw new Error('Boletim sem aluno correspondente no backup.')
      return [id, readGrades(value)]
    })),
  }
}
