'use client'

import { Bell, CalendarDays, CheckCircle2, ChevronDown, Clock3, Download, Upload, ListChecks, Plus, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react'
import {
  EVENT_TYPES, EVENT_STATUSES, countdownLabel, exportIcs, importIcs, readAgendaEvent, readAlertDays, upcomingAlerts,
  type AgendaData, type AgendaEvent, type ChecklistItem,
} from '@/lib/agenda'
import { PanelHead } from './views'
import './agenda.css'

const dateFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeStyle: 'short' })
const SEEN_KEY = 'hub-escolar/agenda-alertas-v1'

function useClock() {
  const [now, setNow] = useState<Date | null>(null)
  useEffect(() => {
    const tick = () => setNow(new Date())
    const first = window.setTimeout(tick, 0)
    const timer = window.setInterval(tick, 15_000)
    window.addEventListener('focus', tick)
    return () => {
      window.clearTimeout(first)
      window.clearInterval(timer)
      window.removeEventListener('focus', tick)
    }
  }, [])
  return now
}

const dueLabel = (days: number) => days === 0 ? 'hoje' : days === 1 ? 'amanhã' : 'em ' + String(days) + ' dias'
function downloadCalendar(events: readonly AgendaEvent[]) {
  const blob = new Blob([exportIcs(events)], { type: 'text/calendar;charset=utf-8' })
  const href = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = href
  link.download = 'hub-escolar-agenda.ics'
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(href), 1000)
}

type NotificationLog = Array<{ key: string; time: number }>
function readSeen(now: number): NotificationLog {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]')
    if (!Array.isArray(list)) return []
    return list.filter((x: unknown): x is NotificationLog[number] => {
      if (x === null || typeof x !== 'object') return false
      const entry = x as Partial<NotificationLog[number]>
      return typeof entry.key === 'string' && typeof entry.time === 'number' && now - entry.time < 365 * 86_400_000
    })
  } catch { return [] }
}

async function showReminder(title: string, options: NotificationOptions) {
  try { new Notification(title, options) }
  catch {
    if (!('serviceWorker' in navigator)) throw new Error('Notificações não suportadas.')
    const reg = await navigator.serviceWorker.getRegistration()
    if (!reg) throw new Error('Notificações não suportadas.')
    // Uma primeira instalação pode ainda estar ativando no momento em que a janela dispara.
    if (!reg.active) throw new Error('O serviço de notificações ainda não está ativo.')
    await reg.showNotification(title, options)
  }
}

export function AgendaNotifications({ data }: { data: AgendaData }) {
  const fired = useRef(new Set<string>())
  useEffect(() => {
    if (!data.alerts.enabled || !data.alerts.desktop || typeof Notification === 'undefined') return
    let cancelled = false
    let running = false
    const tick = async () => {
      if (running || Notification.permission !== 'granted') return
      running = true
      try {
        const now = new Date()
        for (const { event, daysLeft, window: period } of upcomingAlerts(data, now)) {
          if (cancelled) return
          const key = JSON.stringify([event.id, event.dataHora, period])
          const previous = readSeen(+now)
          if (fired.current.has(key) || previous.some(entry => entry.key === key)) continue
          try {
            await showReminder('Agenda escolar: ' + event.titulo, {
              body: event.tipo + ' de ' + event.disciplina + ' · ' + dueLabel(daysLeft),
              tag: key,
            })
            fired.current.add(key)
            try { localStorage.setItem(SEEN_KEY, JSON.stringify([...previous, { key, time: +now }].slice(-4000))) } catch { /* fallback na sessão */ }
          } catch { /* indisponível: o banner interno continua a funcionar */ }
        }
      } finally { running = false }
    }
    void tick()
    const id = window.setInterval(tick, 30_000)
    window.addEventListener('focus', tick)
    return () => {
      cancelled = true
      window.clearInterval(id)
      window.removeEventListener('focus', tick)
    }
  }, [data])
  return null
}

function AgendaEmpty({ children }: { children: ReactNode }) {
  return <div className="agenda-empty"><span className="panel-icon"><CalendarDays size={18} aria-hidden /></span>{children}</div>
}

function EventEditor({ event, save, close }: { event?: AgendaEvent; save: (event: AgendaEvent) => void; close: () => void }) {
  const [checklist, setChecklist] = useState<ChecklistItem[]>(event?.checklist ?? [])
  const [error, setError] = useState('')
  const titleId = useId()

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fields = new FormData(e.currentTarget)
    try {
      save(readAgendaEvent({
        id: event?.id ?? crypto.randomUUID(),
        titulo: fields.get('titulo'), tipo: fields.get('tipo'), disciplina: fields.get('disciplina'),
        dataHora: fields.get('dataHora'), descricao: fields.get('descricao'), status: fields.get('status'), checklist,
      }))
    } catch (issue) { setError(issue instanceof Error ? issue.message : 'Não foi possível salvar.') }
  }

  return <section className="card agenda-editor" aria-labelledby={titleId}>
    <PanelHead icon={<ListChecks size={18} aria-hidden />} title={event ? 'Editar atividade' : 'Nova atividade'}
      subtitle="Defina o prazo e organize seu checklist de revisão."
      action={<button className="icon-btn" onClick={close} title="Fechar editor" aria-label="Fechar editor"><X size={18} /></button>} />
    <form className="fields agenda-form" onSubmit={submit} aria-label={event ? 'Editar atividade' : 'Nova atividade'}>
      <div id={titleId} className="sr-only">{event ? 'Editar atividade' : 'Nova atividade'}</div>
      <label>Título<input name="titulo" required maxLength={120} defaultValue={event?.titulo} placeholder="Ex.: Revisão de funções" /></label>
      <div className="form-pair">
        <label>Tipo<select name="tipo" defaultValue={event?.tipo ?? 'Trabalho'}>{EVENT_TYPES.map(item => <option key={item}>{item}</option>)}</select></label>
        <label>Disciplina<input name="disciplina" required maxLength={80} defaultValue={event?.disciplina} placeholder="Ex.: Matemática" /></label>
      </div>
      <div className="form-pair">
        <label>Data e hora<input name="dataHora" type="datetime-local" min="1900-01-01T00:00" max="9999-12-31T23:59" required defaultValue={event?.dataHora} /></label>
        <label>Status<select name="status" defaultValue={event?.status ?? 'Pendente'}>{EVENT_STATUSES.map(item => <option key={item}>{item}</option>)}</select></label>
      </div>
      <label>Descrição<textarea name="descricao" maxLength={1000} defaultValue={event?.descricao} placeholder="Instruções, materiais ou assunto a revisar" rows={3} /></label>
      <fieldset className="agenda-check-editor">
        <legend>Checklist de revisão</legend>
        {checklist.map((item, index) => <div className="agenda-check-edit-row" key={item.id}>
          <input type="checkbox" checked={item.feito} aria-label={`Concluir item ${index + 1}`} onChange={e => {
            const feito = e.target.checked
            setChecklist(previous => previous.map(row => row.id === item.id ? { ...row, feito } : row))
          }} />
          <input type="text" required maxLength={180} aria-label={`Texto do item ${index + 1}`} placeholder="O que você precisa revisar?" value={item.texto}
            onChange={e => {
              const texto = e.target.value
              setChecklist(previous => previous.map(row => row.id === item.id ? { ...row, texto } : row))
            }} />
          <button type="button" className="icon-btn destructive" aria-label={`Remover item ${index + 1}`} onClick={() => {
            setChecklist(previous => previous.filter(row => row.id !== item.id))
          }}><X size={16} /></button>
        </div>)}
        <button type="button" className="btn secondary agenda-add-check" disabled={checklist.length >= 100}
          onClick={() => setChecklist(previous => [...previous, { id: crypto.randomUUID(), texto: '', feito: false }])}><Plus size={15} />Adicionar item</button>
      </fieldset>
      {error && <p className="agenda-error" role="alert">{error}</p>}
      <div className="agenda-form-actions"><button className="btn secondary" type="button" onClick={close}>Cancelar</button>
        <button className="btn primary" type="submit">Salvar atividade</button></div>
    </form>
  </section>
}

function AlertsEditor({ data, onChange }: { data: AgendaData; onChange: (data: AgendaData) => void }) {
  const [message, setMessage] = useState('')
  async function toggleNotifications() {
    if (data.alerts.desktop && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      onChange({ ...data, alerts: { ...data.alerts, desktop: false } })
      setMessage('Notificações do navegador desativadas.')
      return
    }
    if (typeof Notification === 'undefined' || !window.isSecureContext) {
      setMessage('Notificações indisponíveis neste navegador ou endereço. O banner interno continua funcionando.')
      return
    }
    try {
      const permission = await Notification.requestPermission()
      if (permission !== 'granted') {
        setMessage('Permissão não concedida. O banner interno continua funcionando.')
        return
      }
      if ('serviceWorker' in navigator) {
        void navigator.serviceWorker.register('/agenda-notifications.js').catch(() => { /* API direta pode continuar disponível */ })
      }
      onChange({ ...data, alerts: { ...data.alerts, desktop: true } })
      setMessage('Notificações autorizadas. Os lembretes funcionam enquanto o app estiver aberto.')
    } catch { setMessage('Não foi possível ativar. O banner interno continua disponível.') }
  }
  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const values = new FormData(e.currentTarget)
    try {
      const days = readAlertDays(String(values.get('days') ?? ''))
      const enabled = values.get('enabled') === 'on'
      if (enabled && !days.length) throw new Error('Informe pelo menos um dia ou desative os alertas.')
      onChange({ ...data, alerts: { ...data.alerts, days, enabled } })
      setMessage('Preferências salvas.')
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Preferências inválidas.') }
  }
  return <details className="card agenda-settings">
    <summary><span className="panel-icon"><Bell size={16} aria-hidden /></span><span><strong>Preferências de alerta</strong><small>Antecedência dos lembretes e notificações do navegador.</small></span><ChevronDown size={16} aria-hidden /></summary>
    <form className="fields agenda-form" onSubmit={handleSubmit} aria-label="Preferências de alerta">
      <label className="agenda-check-row"><input name="enabled" type="checkbox" defaultChecked={data.alerts.enabled} /><span>Ativar lembretes da agenda</span></label>
      <label>Dias de antecedência<input name="days" maxLength={150} defaultValue={data.alerts.days.join(', ')} placeholder="7, 3, 1" />
        <span className="field-help">Separe os valores por vírgulas. Use 0 para o dia da atividade.</span>
      </label>
      <div className="agenda-form-actions">
        <button type="button" className="btn secondary" onClick={toggleNotifications}><Bell size={15} />{data.alerts.desktop ? 'Gerenciar notificações' : 'Ativar notificações'}</button>
        <button className="btn primary" type="submit">Salvar alertas</button>
      </div>
      <p className="agenda-muted">Notificações dependem da permissão do navegador e não são garantidas com o app fechado. Use o arquivo .ics para adicionar a atividade ao seu calendário.</p>
      {message && <p className="agenda-feedback" role="status">{message}</p>}
    </form>
  </details>
}

export function AgendaAlertBanner({ data }: { data: AgendaData }) {
  const now = useClock()
  const alerts = now ? upcomingAlerts(data, now) : []
  if (!alerts.length) return null
  return <section className="agenda-alert" aria-label="Alertas de prazo">
    <span className="panel-icon"><Bell size={18} aria-hidden /></span>
    <div><strong>{alerts.length} {alerts.length === 1 ? 'prazo próximo' : 'prazos próximos'}</strong>
      <ul>{alerts.map(({ event, daysLeft }) => <li key={event.id}>{event.titulo} · {event.disciplina} · <b>{dueLabel(daysLeft)}</b></li>)}</ul></div>
  </section>
}

export function AgendaView({ data, onChange }: { data: AgendaData; onChange: (data: AgendaData) => void }) {
  const [editor, setEditor] = useState<'new' | string | null>(null)
  const [removing, setRemoving] = useState<string | null>(null)
  const [filter, setFilter] = useState('Todas')
  const [calendarPreview, setCalendarPreview] = useState<ReturnType<typeof importIcs> | null>(null)
  const [calendarMessage, setCalendarMessage] = useState('')
  const calendarFile = useRef<HTMLInputElement>(null)
  const now = useClock()
  const editorBox = useRef<HTMLDivElement>(null)
  const ordered = [...data.events].sort((a, b) => a.dataHora.localeCompare(b.dataHora))
  const shown = ordered.filter(event => filter === 'Todas' || event.status === filter)
  const activeEvent = data.events.find(event => event.id === editor)

  useEffect(() => {
    if (!editor) return
    editorBox.current?.scrollIntoView({ block: 'nearest' })
    editorBox.current?.querySelector<HTMLInputElement>('input[name=titulo]')?.focus({ preventScroll: true })
  }, [editor])

  async function prepareCalendar(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setCalendarPreview(null)
    setCalendarMessage('')
    try {
      if (file.size > 3 * 1024 * 1024) throw new Error('Use um calendário de até 3 MB.')
      const preview = importIcs(await file.text(), data.events)
      setCalendarPreview(preview)
      if (!preview.events.length) setCalendarMessage('Nenhum evento novo com data e hora pôde ser importado.')
    } catch (err) { setCalendarMessage(err instanceof Error ? err.message : 'Não foi possível ler o calendário.') }
  }
  function saveEvent(event: AgendaEvent) {
    onChange({ ...data, events: activeEvent ? data.events.map(item => item.id === activeEvent.id ? event : item) : [...data.events, event] })
    setEditor(null)
  }
  function toggleCheck(event: AgendaEvent, check: ChecklistItem) {
    onChange({ ...data, events: data.events.map(item => item.id === event.id ? {
      ...item, checklist: item.checklist.map(row => row.id === check.id ? { ...row, feito: !row.feito } : row),
    } : item) })
  }

  return <div className="agenda-layout">
    <AgendaAlertBanner data={data} />
    <AlertsEditor data={data} onChange={onChange} />
    {(editor === 'new' || activeEvent) && <div ref={editorBox}>
      <EventEditor key={editor} event={activeEvent} save={saveEvent} close={() => setEditor(null)} />
    </div>}
    <section className="card agenda-events">
      <PanelHead icon={<CalendarDays size={18} aria-hidden />} title="Atividades da agenda"
        subtitle="Trabalhos, provas, entregas e recuperações em ordem de prazo."
        action={<div className="agenda-inline-actions">
          <button className="btn secondary" disabled={!ordered.length} onClick={() => downloadCalendar(ordered)} title="Exportar todas as atividades"><Download size={16} />Exportar .ics</button>
          <button className="btn secondary" onClick={() => calendarFile.current?.click()}><Upload size={16} />Importar .ics</button>
          <button className="btn primary" onClick={() => { setRemoving(null); setEditor('new') }}><Plus size={16} />Nova atividade</button>
        </div>} />
      <div className="agenda-content">
        <input hidden type="file" ref={calendarFile} accept=".ics,text/calendar" onChange={prepareCalendar} />
        {calendarMessage && <p role="status" className="agenda-feedback">{calendarMessage}</p>}
        {calendarPreview && <div className="hub-inset mb-3">
          <p>{calendarPreview.events.length} novas atividades · {calendarPreview.skipped} ignoradas (repetidas ou incompatíveis).</p>
          {calendarPreview.events.length > 0 && <div className="flex flex-wrap gap-2">
            <button className="btn secondary" onClick={() => setCalendarPreview(null)}>Cancelar importação</button>
            <button className="btn primary" onClick={() => {
              const known = new Set(data.events.map(e => e.id))
              const events = calendarPreview.events.filter(e => !known.has(e.id))
              if (events.length) onChange({ ...data, events:[...data.events,...events] })
              setCalendarPreview(null)
              setCalendarMessage(events.length + ' atividades importadas.')
            }}>Adicionar à agenda</button>
          </div>}
        </div>}
        <label className="filter"><span>Status</span><select value={filter} onChange={e => setFilter(e.target.value)}>
          <option>Todas</option>{EVENT_STATUSES.map(status => <option key={status}>{status}</option>)}</select></label>
        {!shown.length && <AgendaEmpty><div><strong>{data.events.length ? 'Nenhuma atividade neste filtro' : 'Nenhuma atividade cadastrada'}</strong>
          <p>{data.events.length ? 'Escolha outro status para ver mais atividades.' : 'Adicione a primeira prova, entrega ou trabalho para organizar os prazos.'}</p></div></AgendaEmpty>}
        {shown.map(event => <article key={event.id} className="agenda-event">
          <div className="agenda-event-top"><span className="sub-badge">{event.tipo}</span><span className={event.status === 'Concluído' ? 'sub-badge good' : 'sub-badge'}>{event.status}</span>
            <span className="agenda-countdown"><Clock3 size={13} aria-hidden />{now ? countdownLabel(event, now) : 'Contagem regressiva'}</span></div>
          <h3>{event.titulo}</h3>
          <p className="agenda-meta">{event.disciplina} · <time dateTime={event.dataHora} suppressHydrationWarning>{dateFormat.format(new Date(event.dataHora))}</time></p>
          {event.descricao && <p className="agenda-description">{event.descricao}</p>}
          {event.checklist.length > 0 && <details className="agenda-check-preview">
            <summary><CheckCircle2 size={15} aria-hidden />Checklist de revisão · {event.checklist.filter(item => item.feito).length}/{event.checklist.length}</summary>
            <ul>{event.checklist.map(item => <li key={item.id}><label className="agenda-check-row">
              <input type="checkbox" checked={item.feito} onChange={() => toggleCheck(event, item)} /><span>{item.texto}</span></label></li>)}</ul>
          </details>}
          {removing === event.id ? <div className="agenda-remove" role="group" aria-label={'Confirmar exclusão de ' + event.titulo}>
            <span>Excluir esta atividade?</span><button className="btn secondary" onClick={() => setRemoving(null)}>Cancelar</button>
            <button className="btn danger" onClick={() => {
              onChange({ ...data, events: data.events.filter(item => item.id !== event.id) })
              if (editor === event.id) setEditor(null)
              setRemoving(null)
            }}>Confirmar exclusão</button>
          </div> : <div className="agenda-inline-actions">
            <button className="btn secondary" onClick={() => { setRemoving(null); setEditor(event.id) }} aria-label={'Editar atividade: ' + event.titulo}>Editar</button>
            <button className="btn secondary" onClick={() => downloadCalendar([event])} aria-label={'Exportar .ics: ' + event.titulo}>.ics</button>
            <button className="btn secondary agenda-delete" onClick={() => setRemoving(event.id)} aria-label={'Excluir atividade: ' + event.titulo}>Excluir</button>
          </div>}
        </article>)}
        {!!ordered.length && <p className="agenda-muted">O .ics usa o fuso local do aparelho ao exportar. Atividades não são sincronizadas automaticamente com outros calendários.</p>}
      </div>
    </section>
  </div>
}
