export const WEEKDAYS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta'] as const
export const SLOTS = 6
export const DAY_MS = 86_400_000
export type Week = 'A' | 'B'
export type ScheduleException = { data: string; tipo: 'Sem aula' | Week; motivo: string }
export type SchoolSchedule = {
  A: string[][]
  B: string[][]
  alternar: boolean
  inicioSemanaA: string
  excecoes: ScheduleException[]
}
export type Period = { numero: number; disciplina: string }

export const normalized = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase().replace(/\s+/g, ' ')
export const blankMatrix = () => Array.from({ length: WEEKDAYS.length }, () => Array<string>(SLOTS).fill(''))
export const defaultSchedule = (): SchoolSchedule => ({ A: blankMatrix(), B: blankMatrix(), alternar: false, inicioSemanaA: '2026-02-02', excecoes: [] })

export function calendarDate(date: unknown): date is string {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false
  const value = new Date(date + 'T00:00:00Z')
  return Number.isFinite(+value) && value.toISOString().slice(0, 10) === date
}
const utc = (date: string) => Date.parse(date + 'T00:00:00Z')
export function isMonday(date: unknown): date is string {
  return calendarDate(date) && new Date(utc(date)).getUTCDay() === 1
}
export function parseSchedule(raw: unknown): SchoolSchedule {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Grade inválida no backup.')
  const s = raw as Record<string, unknown>
  function matrix(value: unknown): string[][] {
    if (!Array.isArray(value) || value.length !== 5) throw new Error('A grade deve ter cinco dias.')
    return value.map(column => {
      if (!Array.isArray(column) || column.length !== SLOTS || column.some(x => typeof x !== 'string' || x.length > 90 || x.includes('\u0000'))) {
        throw new Error('Cada dia deve ter seis células com até 90 caracteres.')
      }
      return column.map((x: string) => x.trim())
    })
  }
  const { alternar, inicioSemanaA, excecoes } = s
  if (typeof alternar !== 'boolean' || !isMonday(inicioSemanaA) || !Array.isArray(excecoes)) throw new Error('Calendário da grade inválido.')
  const seen = new Set<string>()
  return {
    A: matrix(s.A), B: matrix(s.B), alternar, inicioSemanaA,
    excecoes: excecoes.map((raw: unknown) => {
      if (!raw || typeof raw !== 'object') throw new Error('Exceção inválida.')
      const x = raw as Record<string, unknown>
      if (!calendarDate(x.data) || seen.has(x.data) || (x.tipo !== 'Sem aula' && x.tipo !== 'A' && x.tipo !== 'B') ||
        typeof x.motivo !== 'string' || x.motivo.length > 120) throw new Error('Exceção inválida ou repetida.')
      seen.add(x.data)
      return { data: x.data, tipo: x.tipo, motivo: x.motivo.trim() }
    }),
  }
}
export function daySchedule(schedule: SchoolSchedule, date: string) {
  if (!calendarDate(date)) return { periodos: [] as Period[], fechado: false, motivo: '', semana: 'A' as Week, disponivel: false }
  const day = new Date(utc(date)).getUTCDay()
  const exception = schedule.excecoes.find(x => x.data === date)
  const altIndex = Math.floor((utc(date) - utc(schedule.inicioSemanaA)) / (7 * DAY_MS))
  const week: Week = exception?.tipo === 'A' || exception?.tipo === 'B' ? exception.tipo : schedule.alternar && Math.abs(altIndex % 2) === 1 ? 'B' : 'A'
  if (exception?.tipo === 'Sem aula' || day === 0 || day === 6) {
    return { periodos: [] as Period[], fechado: true, motivo: exception?.motivo || 'Dia sem aula', semana: week, disponivel: false }
  }
  const column = schedule[week][day - 1]
  return { periodos: column.map((disciplina, i) => ({ numero: i + 1, disciplina })), fechado: false,
    motivo: exception?.motivo ?? '', semana: week, disponivel: column.some(Boolean) }
}
