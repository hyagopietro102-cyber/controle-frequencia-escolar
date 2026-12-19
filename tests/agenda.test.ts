import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  calendarDaysUntil, countdownLabel, emptyAgenda, exportIcs, isLocalDateTime, readAgenda, readAgendaEvent, readAlertDays, upcomingAlerts,
  type AgendaEvent,
} from '../src/lib/agenda'

const sample: AgendaEvent = {
  id: 'math',
  titulo: 'Prova de matemática',
  tipo: 'Prova',
  disciplina: 'Matemática',
  dataHora: '2026-06-19T09:45',
  descricao: 'Funções e equações',
  status: 'Pendente',
  checklist: [{ id: 'one', texto: 'Ler capítulo', feito: false }],
}

test('agenda: valida datas, listas, tipos e respectivos valores', () => {
  assert.equal(isLocalDateTime('2024-02-29T09:00'), true)
  assert.equal(isLocalDateTime('2026-02-29T09:00'), false)
  assert.equal(isLocalDateTime('2026-04-31T09:00'), false)
  assert.equal(isLocalDateTime('2026-06-19T24:45'), false)
  assert.equal(isLocalDateTime('2026-06-19T09:45Z'), false)
  assert.deepEqual(readAgendaEvent(sample), sample)
  assert.throws(() => readAgendaEvent({ ...sample, tipo: 'Inexistente' }))
  assert.throws(() => readAgendaEvent({ ...sample, checklist: [...sample.checklist, ...sample.checklist] }))
  assert.throws(() => readAgenda({ ...emptyAgenda(), events: [sample, sample] }))
  assert.throws(() => readAgenda({ ...emptyAgenda(), alerts: { days: [-1], desktop: false, enabled: true } }))
  assert.deepEqual(readAgenda({ ...emptyAgenda(), events: [sample] }).events, [sample])
})

test('agenda: parser e seleção de lembretes sem incluir atrasados ou concluídos', () => {
  assert.deepEqual(readAlertDays('1, 7;3 0,7'), [7, 3, 1, 0])
  assert.throws(() => readAlertDays('366'))
  assert.throws(() => readAlertDays('0.5'))
  const now = new Date(2026, 5, 16, 22, 30)
  assert.equal(calendarDaysUntil(sample.dataHora, now), 3)
  const data = { ...emptyAgenda(), events: [
    sample, { ...sample, id: 'finished', status: 'Concluído' as const },
    { ...sample, id: 'yesterday', dataHora: '2026-06-15T09:45' },
  ] }
  const reminders = upcomingAlerts(data, now)
  assert.deepEqual(reminders, [{ event: sample, daysLeft: 3, window: 3 }])
  assert.deepEqual(upcomingAlerts({ ...data, alerts: { ...data.alerts, enabled: false } }, now), [])
  assert.match(countdownLabel(sample, now), /^Em 2 d 11 h$/)
  assert.equal(countdownLabel(sample, new Date(2026, 5, 19, 10)), 'Prazo vencido')
  assert.equal(countdownLabel({ ...sample, status: 'Concluído' }, now), 'Atividade concluída')
})

test('agenda: iCalendar converte horário local para UTC e escapa/dobra linhas UTF-8', () => {
  const long = '📚 funções; revisão, análise de gráficos '.repeat(6).trim()
  const ics = exportIcs([{ ...sample, titulo: long, descricao: 'linha um\nlinha dois \\ ok' }], new Date('2025-12-01T01:02:03Z'))
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'))
  assert.ok(ics.includes('DTSTAMP:20251201T010203Z\r\n'))
  const expectedDate = new Date(2026, 5, 19, 9, 45).toISOString().replace(/[-:]|\.000/g, '')
  assert.ok(ics.includes('DTSTART:' + expectedDate + '\r\n'))
  assert.ok(ics.includes('\r\n '))
  assert.ok(ics.split('\r\n').every(line => Buffer.byteLength(line, 'utf8') <= 75))
  const unfolded = ics.replaceAll('\r\n ', '')
  assert.ok(unfolded.includes('funções\\; revisão\\,'))
  assert.ok(unfolded.includes('linha um\\nlinha dois \\\\ ok'))
  assert.ok(unfolded.includes('[ ] Ler capítulo'))
})

test('importa .ics local/UTC, preserva os dados do Hub e não duplica UID', async () => {
  const { exportIcs, importIcs, readAgendaEvent } = await import('../src/lib/agenda')
  const event = readAgendaEvent({ id:'prova', titulo:'Prova, revisão', disciplina:'História', tipo:'Prova', dataHora:'2026-12-21T09:30',
    descricao:'Conteúdo; exercícios', status:'Em andamento', checklist:[{id:'item',texto:'Leitura',feito:false}] })
  const ics = exportIcs([event],new Date('2026-12-01T00:00Z'))
  assert.deepEqual(importIcs(ics,[]),{events:[event],skipped:0})
  assert.deepEqual(importIcs(ics,[event]),{events:[],skipped:1})
  const external = [
    'BEGIN:VCALENDAR','VERSION:2.0','BEGIN:VEVENT','UID:fixture','DTSTART;TZID=America/Sao_Paulo:20261221T093000',
    'SUMMARY:Outra entrega','END:VEVENT','BEGIN:VEVENT','UID:repeat','DTSTART:20261221T080000Z','RRULE:FREQ=DAILY',
    'SUMMARY:Recorrente','END:VEVENT','END:VCALENDAR',
  ].join('\r\n')
  const parsed = importIcs(external,[])
  assert.equal(parsed.events.length,1)
  assert.equal(parsed.events[0].titulo,'Outra entrega')
  assert.equal(+new Date(parsed.events[0].dataHora),+new Date('2026-12-21T12:30:00Z'))
  assert.equal(parsed.skipped,1)
})
