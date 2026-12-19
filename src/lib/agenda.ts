export const EVENT_TYPES = ['Trabalho', 'Prova', 'Entrega', 'Recuperação'] as const
export const EVENT_STATUSES = ['Pendente', 'Em andamento', 'Concluído'] as const
export type EventType = typeof EVENT_TYPES[number]
export type EventStatus = typeof EVENT_STATUSES[number]

export interface ChecklistItem { id: string; texto: string; feito: boolean }
export interface AgendaEvent {
  id: string
  titulo: string
  tipo: EventType
  disciplina: string
  dataHora: string
  descricao: string
  status: EventStatus
  checklist: ChecklistItem[]
}
export interface AgendaAlerts { enabled: boolean; days: number[]; desktop: boolean }
export interface AgendaData { events: AgendaEvent[]; alerts: AgendaAlerts }

export const emptyAgenda = (): AgendaData => ({ events: [], alerts: { enabled: true, days: [7, 3, 1], desktop: false } })

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

function readText(value: unknown, length: number, required = true): string {
  if (typeof value !== 'string' || value.length > length || (required && !value.trim()) || value.includes('\0')) {
    throw new Error('Há texto ausente ou inválido na agenda.')
  }
  return value.trim()
}

export const isEventType = (value: unknown): value is EventType => EVENT_TYPES.some(type => type === value)
export const isEventStatus = (value: unknown): value is EventStatus => EVENT_STATUSES.some(status => status === value)
const isAlertDay = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 365

export function readAlertDays(value: string): number[] {
  if (!value.trim()) return []
  const parts = value.trim().split(/[,;\s]+/)
  if (parts.some(part => !/^\d{1,3}$/.test(part))) throw new Error('Informe dias inteiros separados por vírgulas.')
  const days = parts.map(Number)
  if (!days.every(isAlertDay)) throw new Error('Defina lembretes entre 0 e 365 dias.')
  return [...new Set(days)].sort((a, b) => b - a)
}

export function isLocalDateTime(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return false
  const [year, month, day, h, m] = value.split(/[-T:]/).map(Number)
  if (year < 1900 || month < 1 || month > 12 || day < 1 || day > 31 || h > 23 || m > 59) return false
  const date = new Date(Date.UTC(year, month - 1, day, h, m))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

export function readAgendaEvent(value: unknown): AgendaEvent {
  if (!isRecord(value) || !isEventType(value.tipo) || !isEventStatus(value.status) ||
    !isLocalDateTime(value.dataHora) || !Array.isArray(value.checklist) || value.checklist.length > 100) {
    throw new Error('Há uma atividade inválida na agenda.')
  }
  const ids = new Set<string>()
  const checklist = value.checklist.map((item: unknown): ChecklistItem => {
    if (!isRecord(item) || typeof item.feito !== 'boolean') throw new Error('Há um item inválido no checklist.')
    const id = readText(item.id, 100)
    if (ids.has(id)) throw new Error('Há itens com identificador repetido no checklist.')
    ids.add(id)
    return { id, texto: readText(item.texto, 180), feito: item.feito }
  })
  return {
    id: readText(value.id, 100), titulo: readText(value.titulo, 120), tipo: value.tipo,
    disciplina: readText(value.disciplina, 80), dataHora: value.dataHora,
    descricao: readText(value.descricao, 1000, false), status: value.status, checklist,
  }
}

export function readAgenda(value: unknown): AgendaData {
  if (!isRecord(value) || !Array.isArray(value.events) || !isRecord(value.alerts) ||
    typeof value.alerts.enabled !== 'boolean' || typeof value.alerts.desktop !== 'boolean' ||
    !Array.isArray(value.alerts.days) || !value.alerts.days.every(isAlertDay)) {
    throw new Error('Configuração da agenda inválida.')
  }
  const ids = new Set<string>()
  const events = value.events.map(readAgendaEvent)
  for (const event of events) {
    if (ids.has(event.id)) throw new Error('Há atividades com identificador repetido.')
    ids.add(event.id)
  }
  return { events, alerts: {
    enabled: value.alerts.enabled,
    desktop: value.alerts.desktop,
    days: [...new Set(value.alerts.days as number[])].sort((a, b) => b - a),
  } }
}
const dayLength = 86_400_000

/** Dias do calendário local, independentes de dias de 23 ou 25 h. */
export function calendarDaysUntil(localDateTime: string, now: Date): number {
  const [year, month, day] = localDateTime.slice(0, 10).split('-').map(Number)
  return (Date.UTC(year, month - 1, day) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / dayLength
}

export function upcomingAlerts(data: AgendaData, now: Date) {
  if (!data.alerts.enabled || !data.alerts.days.length) return []
  const days = [...data.alerts.days].sort((a, b) => a - b)
  return data.events
    .filter(event => event.status !== 'Concluído' && new Date(event.dataHora).getTime() >= now.getTime())
    .flatMap(event => {
      const daysLeft = calendarDaysUntil(event.dataHora, now)
      const window = days.find(n => daysLeft <= n)
      return typeof window === 'number' ? [{ event, daysLeft, window }] : []
    })
    .sort((a, b) => a.event.dataHora.localeCompare(b.event.dataHora))
}

export function countdownLabel(event: Pick<AgendaEvent, 'dataHora' | 'status'>, now: Date) {
  if (event.status === 'Concluído') return 'Atividade concluída'
  const minutes = (new Date(event.dataHora).getTime() - now.getTime()) / 60_000
  if (minutes < 0) return 'Prazo vencido'
  if (minutes < 1) return 'Agora'
  const days = Math.floor(minutes / 1440)
  const hours = Math.floor((minutes % 1440) / 60)
  return days > 0 ? `Em ${days} d ${hours} h` : hours > 0 ? `Em ${hours} h ${Math.floor(minutes % 60)} min` : `Em ${Math.ceil(minutes)} min`
}

const icsText = (value: string) => value.replaceAll('\\', '\\\\').replace(/\r\n|\r|\n/g, '\\n').replaceAll(';', '\\;').replaceAll(',', '\\,')
const icsDate = (value: Date) => value.toISOString().replace(/[-:]|\.\d{3}/g, '')
const encoder = new TextEncoder()
function foldIcs(line: string): string {
  let bytes = 0
  let folded = ''
  for (const char of line) {
    const size = encoder.encode(char).length
    if (bytes + size > 75) {
      folded += '\r\n '
      bytes = 1
    }
    folded += char
    bytes += size
  }
  return folded
}

/** DTSTART é UTC; o horário cadastrado é interpretado no fuso local no momento da exportação. */
export function exportIcs(events: readonly AgendaEvent[], now = new Date()): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Hub Escolar//Agenda Escolar//PT-BR', 'CALSCALE:GREGORIAN']
  for (const event of events) {
    const description = [event.disciplina, event.tipo, event.descricao,
      ...event.checklist.map(item => (item.feito ? '[x] ' : '[ ] ') + item.texto)].filter(Boolean).join('\n')
    // Codificação de identificador evita caracteres de controle no campo UID.
    const uid = [...encoder.encode(event.id)].map(byte => byte.toString(16).padStart(2, '0')).join('')
    lines.push('BEGIN:VEVENT',
      `UID:${uid}@hub-escolar.local`,
      `DTSTAMP:${icsDate(now)}`,
      `DTSTART:${icsDate(new Date(event.dataHora))}`,
      `SUMMARY:${icsText(event.titulo)}`,
      `DESCRIPTION:${icsText(description)}`,
      `X-HUB-ESCOLAR:${icsText(JSON.stringify({ tipo:event.tipo, disciplina:event.disciplina, status:event.status, descricao:event.descricao, checklist:event.checklist }))}`,
      'END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  return lines.map(foldIcs).join('\r\n') + '\r\n'
}

const unescapeIcs = (value: string) => value.replace(/\\([nN,;\\])/g, (_, c: string) => c === 'n' || c === 'N' ? '\n' : c)
function localValue(time: number) {
  const date = new Date(time)
  return new Date(time - date.getTimezoneOffset() * 60000).toISOString().slice(0,16)
}
function zonedValue(wall: string, zone: string) {
  const formatter = new Intl.DateTimeFormat('en-CA', { timeZone:zone, year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23' })
  const asWall = (time: number) => {
    const parts = Object.fromEntries(formatter.formatToParts(new Date(time)).map(p => [p.type,p.value]))
    return parts.year + '-' + parts.month + '-' + parts.day + 'T' + parts.hour + ':' + parts.minute
  }
  const expected = Date.parse(wall+'Z')
  let guess = expected
  for (let tries=0; tries<4; tries++) {
    const actual = asWall(guess)
    if (actual === wall) return localValue(guess)
    guess += expected - Date.parse(actual+'Z')
  }
  throw new Error('Horário inexistente nesse fuso.')
}
function fromIcsDate(value: string, parameter: string) {
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(?:\d{2})?(Z)?$/.exec(value)
  if (!m) throw new Error('Evento sem data/hora compatível.')
  const wall = m[1]+'-'+m[2]+'-'+m[3]+'T'+m[4]+':'+m[5]
  if (!isLocalDateTime(wall)) throw new Error('Data/hora inválida.')
  if (m[6]) return localValue(Date.parse(wall+'Z'))
  const zone = /(?:^|;)TZID=(?:"([^"]+)"|([^;]+))/i.exec(parameter)
  return zone ? zonedValue(wall, zone[1] ?? zone[2]) : wall
}

export function importIcs(raw: string, known: readonly AgendaEvent[]) {
  const seen = new Set(known.map(x => x.id))
  const events: AgendaEvent[] = []
  let skipped = 0
  const content = raw.replace(/^\uFEFF/, '').replace(/\r?\n[ \t]/g,'')
  if (!/^BEGIN:VCALENDAR\s*$/im.test(content) || !/^END:VCALENDAR\s*$/im.test(content)) {
    throw new Error('O arquivo não é um calendário .ics válido.')
  }
  const lines = content.split(/\r?\n/)
  let fields: Map<string, {value:string; parameter:string}> | null = null
  let nested = 0
  for (const line of lines) {
    if (line.toUpperCase() === 'BEGIN:VEVENT') { fields = new Map(); nested = 0; continue }
    if (!fields) continue
    if (line.toUpperCase() === 'END:VEVENT') {
      try {
        if (['RRULE','RDATE','RECURRENCE-ID'].some(x => fields!.has(x))) throw new Error('Evento recorrente.')
        const uid = fields.get('UID')?.value.trim()
        const date = fields.get('DTSTART')
        if (!uid || !date) throw new Error('Evento sem UID ou hora.')
        const ownUid = /^([0-9a-f]+)@hub-escolar\.local$/i.exec(uid)
        const original = ownUid?.[1].match(/.{2}/g)
        const id = original ? new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(original, pair => parseInt(pair,16))) : 'ics:' + uid
        if (seen.has(id)) throw new Error('Já importado.')
        const meta = fields.get('X-HUB-ESCOLAR')?.value
        const details = meta && ownUid ? JSON.parse(unescapeIcs(meta)) : {
          tipo:'Entrega', disciplina:'A classificar', status:'Pendente',
          descricao: unescapeIcs(fields.get('DESCRIPTION')?.value ?? '').slice(0,1000), checklist:[],
        }
        const event = readAgendaEvent({ ...details, id, dataHora:fromIcsDate(date.value,date.parameter),
          titulo:unescapeIcs(fields.get('SUMMARY')?.value ?? 'Evento sem título').slice(0,120) })
        events.push(event); seen.add(id)
      } catch { skipped++ }
      fields = null; continue
    }
    if (/^BEGIN:/i.test(line)) { nested++; continue }
    if (/^END:/i.test(line)) { nested = Math.max(0,nested-1); continue }
    if (nested) continue
    const colon = line.indexOf(':')
    if (colon <= 0) continue
    const [name,...parameters] = line.slice(0,colon).split(';')
    fields.set(name.toUpperCase(),{value:line.slice(colon+1),parameter:parameters.join(';')})
  }
  return { events, skipped }
}
