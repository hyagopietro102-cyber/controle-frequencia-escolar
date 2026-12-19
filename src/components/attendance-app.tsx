'use client'

import {
  Activity, ArrowDownToLine, ArrowLeft, ArrowUpFromLine, CalendarDays, ChevronDown, CircleAlert,
  ClipboardPlus, Database, GraduationCap, LayoutDashboard, LockKeyhole, Monitor, Plus, Settings2,
  Users, X, CalendarClock, CalendarCheck, NotebookPen,
} from 'lucide-react'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { ChangeEvent, FormEvent, ReactNode } from 'react'
import { studentRows, DIAS_POR_SEMANA } from '@/lib/attendance'
import type { Absence, Book, Status, Student, Theme } from '@/lib/attendance'
import { FILE_LIMIT, fromCsv, readBook, toCsv } from '@/lib/backup'
import { getServerSnapshot, getSnapshot, saveBook, setTheme, subscribe } from '@/lib/book-store'
import { ClassView, Empty, Individual, num, PanelHead, shortPct } from './views'
import { defaultHub, type HubData } from '@/lib/hub'
import { emptyGrades } from '@/lib/grades'
import { AgendaAlertBanner, AgendaNotifications, AgendaView } from './agenda-view'
import { GradesView } from './grades-view'
import { ScheduleView } from './schedule-view'
import { AbsenceForm } from './absence-form'
import './hub.css'

const initialHub = defaultHub()
const ungraded = emptyGrades()
type View = 'mine' | 'class' | 'schedule' | 'agenda' | 'grades'
const labels: Record<View, string> = { mine: 'Minha visão', class: 'Visão da turma', schedule: 'Horário', agenda: 'Agenda', grades: 'Notas' }
const descriptions = {
  schedule: ['Horário escolar', 'Monte a grade semanal, importe um PDF e organize exceções no calendário.'],
  agenda: ['Agenda escolar', 'Acompanhe provas, trabalhos, entregas e o que precisa revisar.'],
  grades: ['Boletim de notas', 'Confira suas médias por trimestre e simule os resultados que ainda faltam.'],
}

type Dialog =
  | { type: 'student'; student?: Student }
  | { type: 'edit-absence'; absence: Absence }
  | { type: 'delete-student'; student: Student }
  | { type: 'delete-absence'; absence: Absence }
  | { type: 'settings' }
  | { type: 'backup' }
  | { type: 'import'; book: Book; filename: string }

const themeOptions = [['dark', 'Escuro'], ['light', 'Claro'], ['system', 'Sistema']] as const

function download(content: string, type: string, filename: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.append(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 5000)
}

function Modal({ title, subtitle, close, children }: {
  title: string; subtitle: string; close: () => void; children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const modal = ref.current
    modal?.showModal()
    return () => { modal?.close() }
  }, [])
  return <dialog ref={ref} aria-labelledby="modal-title" aria-describedby="modal-summary"
    onCancel={e => { e.preventDefault(); close() }}
    onClick={e => { if (e.target === e.currentTarget) close() }}>
    <div className="modal-inner">
      <header className="modal-head"><div><h2 id="modal-title">{title}</h2><p id="modal-summary">{subtitle}</p></div>
        <button type="button" className="icon-btn" onClick={close} aria-label="Fechar"><X size={20} /></button></header>
      {children}
    </div>
  </dialog>
}

export function AttendanceApp() {
  const { book, theme, warning } = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
  const [view, setView] = useState<View>('mine')
  const [selected, setSelected] = useState('hyago')
  const [filter, setFilter] = useState<Status | 'Todos'>('Todos')
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [formVersion, setFormVersion] = useState(0)
  const [recentDate, setRecentDate] = useState<string>()
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const quick = useRef<HTMLElement>(null)
  const hub = book.hub ?? initialHub
  const students = studentRows(book)
  const current = students.find(s => s.id === selected) ?? students[0]
  const entries = book.faltas.filter(f => f.alunoId === current?.id).sort((a,b) => b.data.localeCompare(a.data))
  const close = () => setDialog(null)
  const launch = () => {
    if (!book.alunos.length) { setDialog({ type: 'student' }); return }
    if (view !== 'mine') setView('mine')
    requestAnimationFrame(() => {
      quick.current?.scrollIntoView({ block: 'nearest' })
      quick.current?.querySelector('select')?.focus({ preventScroll: true })
    })
  }
  function commit(next: Book, message: string) {
    try { saveBook(readBook(next)); setNotice({ text: message }); close(); return true }
    catch (error) { setNotice({ text: error instanceof Error ? error.message : 'Não foi possível validar os dados.', error: true }); return false }
  }
  function saveModule<K extends keyof HubData>(field: K, value: HubData[K], message: string, turma = book.turma) {
    return commit({ ...book, turma, versao: 2, hub: { ...hub, [field]: value } }, message)
  }
  function addAbsence(values: Omit<Absence, 'id'>) {
    if (commit({ ...book, versao: 2, hub, faltas: [...book.faltas, { id: crypto.randomUUID(), ...values }] },
      values.abonada ? 'Falta abonada registrada.' : 'Falta registrada.')) {
      setSelected(values.alunoId)
      setRecentDate(values.data)
      setFormVersion(n => n + 1)
    }
  }
  function saveStudent(e: FormEvent<HTMLFormElement>, student?: Student) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const annual = String(form.get('totalAulasAno') ?? '').trim()
    const values: Student = {
      id: student?.id ?? crypto.randomUUID(), nome: String(form.get('nome') ?? '').trim(),
      ...(annual ? { totalAulasAno: Number(annual) } : {}),
    }
    if (!values.nome) { setNotice({ text: 'Informe o nome do aluno.', error: true }); return }
    setSelected(values.id)
    commit({ ...book, alunos: student ? book.alunos.map(a => a.id === student.id ? values : a) : [...book.alunos, values] },
      student ? 'Aluno atualizado.' : 'Aluno cadastrado.')
  }
  function saveSettings(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    commit({ ...book, turma: String(form.get('turma') ?? '').trim(), regras: {
      totalAulasAno: Number(form.get('totalAulasAno')), aulasPorDia: Number(form.get('aulasPorDia')),
      minimoPercentual: Number(form.get('minimoPercentual')),
    } }, 'Regras da turma atualizadas.')
  }
  function exportFile(format: 'json' | 'csv') {
    download(format === 'json' ? JSON.stringify(book, null, 2) + '\n' : toCsv(book),
      format === 'json' ? 'application/json;charset=utf-8' : 'text/csv;charset=utf-8',
      'frequencia-turma-' + book.turma.replace(/[^\w-]+/g, '-') + '.' + format)
    setNotice({ text: 'Exportação ' + format.toUpperCase() + ' preparada.' })
  }
  async function importFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.currentTarget.files?.[0]
    e.currentTarget.value = ''
    if (!file) return
    try {
      if (file.size > FILE_LIMIT) throw new Error('O arquivo precisa ter até 5 MB.')
      const format = file.name.split('.').pop()?.toLowerCase()
      if (format !== 'json' && format !== 'csv') throw new Error('Selecione um arquivo JSON ou CSV.')
      const raw = await file.text()
      const parsed = format === 'csv' ? fromCsv(raw) : readBook(JSON.parse(raw.replace(/^\uFEFF/, '')))
      setDialog({ type: 'import', book: parsed, filename: file.name })
      setNotice(null)
    } catch (error) {
      setNotice({ text: error instanceof SyntaxError ? 'JSON inválido. Nenhum dado foi alterado.' :
        error instanceof Error ? error.message : 'Falha ao ler o arquivo.', error: true })
      // Deixa mensagens de erro acessíveis também ao teclado fora do modal de backup.
      close()
    }
  }
  const noticeView = notice && <div className={'toast ' + (notice.error ? 'toast-error' : '')} role={notice.error ? 'alert' : 'status'}>
    {notice.error ? <CircleAlert size={17} /> : <Activity size={17} />}<span>{notice.text}</span>
    <button className="icon-btn" aria-label="Dispensar aviso" onClick={() => setNotice(null)}><X size={16} /></button></div>

  return <div className="shell">
    <AgendaNotifications data={hub.agenda} />
    <a href="#conteudo" className="skip">Pular para o conteúdo</a>
    <aside className="sidebar" aria-label="Barra lateral">
      <div className="brand"><div className="brand-icon"><Activity size={24} strokeWidth={2.15} /></div>
        <div><strong>Frequência<span>.</span></strong><small>HUB ESCOLAR</small></div></div>
      <div className="semester"><span className="semester-icon"><GraduationCap size={19} /></span>
        <div><strong>Turma {book.turma}</strong><small>2ª Série · Ano letivo 2026</small></div></div>
      <nav className="navigation" aria-label="Visões do painel"><span className="nav-caption">PAINEL</span>
        <button className="nav-item" aria-current={view === 'mine' ? 'page' : undefined} onClick={() => setView('mine')}><LayoutDashboard size={18} />Minha visão</button>
        <button className="nav-item" aria-current={view === 'class' ? 'page' : undefined} onClick={() => setView('class')}><Users size={18} />Visão da turma</button>
        <span className="nav-caption secondary-caption">ORGANIZAÇÃO</span>
        <button className="nav-item" aria-current={view === 'schedule' ? 'page' : undefined} onClick={() => setView('schedule')}><CalendarClock size={18} />Horário</button>
        <button className="nav-item" aria-current={view === 'agenda' ? 'page' : undefined} onClick={() => setView('agenda')}><CalendarCheck size={18} />Agenda</button>
        <button className="nav-item" aria-current={view === 'grades' ? 'page' : undefined} onClick={() => setView('grades')}><NotebookPen size={18} />Notas</button>
        <span className="nav-caption secondary-caption">GERENCIAR</span>
        <button className="nav-item" onClick={() => setDialog({ type: 'settings' })}><Settings2 size={18} />Configurações</button>
        <button className="nav-item" onClick={() => setDialog({ type: 'backup' })}><Database size={18} />Backup de dados</button>
      </nav>
      <div className="sidebar-bottom"><LockKeyhole size={17} /><div><strong>Dados neste navegador</strong><p>Faça backups para não perder seus registros.</p></div></div>
    </aside>
    <div className="workspace">
      <header className="topbar"><div className="breadcrumb"><span>Frequência escolar</span><span aria-hidden="true">/</span><strong>{labels[view]}</strong></div>
        <div className="theme-box"><Monitor size={16} aria-hidden="true" /><select aria-label="Tema" value={theme} onChange={e => setTheme(e.target.value as Theme)}>
          {themeOptions.map(([value,label]) => <option value={value} key={value}>{label}</option>)}</select><ChevronDown size={13} aria-hidden="true" /></div>
      </header>
      <main id="conteudo" className="content">
        {warning && <p className="warning" role="status"><CircleAlert size={18} />{warning}</p>}
        <header className="hero"><div><div className="eyebrow"><span /> BOLETIM 2026 <i /> TURMA {book.turma}</div>
          <h1>{view === 'mine' ? 'Minha frequência' : view === 'class' ? 'Frequência da turma' : descriptions[view][0]}</h1>
          <p>{view === 'mine' ? 'Acompanhe suas faltas e saiba quanto ainda pode faltar.' : view === 'class' ? 'Compare a frequência dos alunos e identifique quem precisa de atenção.' : descriptions[view][1]}</p></div>
          <div className="hero-actions">
            {(view === 'mine' || view === 'grades') && current && <label className="student-select"><GraduationCap size={17} aria-hidden="true" />
              <select aria-label={view === 'grades' ? 'Aluno do boletim' : 'Aluno da visão individual'} value={current.id} onChange={e => setSelected(e.target.value)}>
                {book.alunos.map(a => <option value={a.id} key={a.id}>{a.nome}</option>)}</select><ChevronDown size={14} aria-hidden="true" /></label>}
            {(view === 'mine' || view === 'class' || (view === 'grades' && !current)) &&
              <button className="btn primary" onClick={() => view === 'mine' && current ? launch() : setDialog({ type: 'student' })}>
                <Plus size={18} />{view === 'mine' && current ? 'Nova falta' : 'Novo aluno'}</button>}
          </div>
        </header>
        {view === 'mine' && hub.agenda.events.length > 0 && <div className="mb-4 empty:hidden"><AgendaAlertBanner data={hub.agenda} /></div>}
        {view === 'mine' ? current ? <>
          <div className="individual-layout">
            <div className="individual-main"><Individual row={current} entries={entries}
              onEdit={absence => setDialog({ type: 'edit-absence', absence })} onDelete={absence => setDialog({ type: 'delete-absence', absence })} /></div>
            <aside ref={quick} className="card quick" aria-label="Lançamento rápido">
              <PanelHead icon={<ClipboardPlus size={19} />} title="Lançamento rápido" subtitle="Registre uma falta em poucos passos." />
              <AbsenceForm key={current.id + ':' + formVersion} students={book.alunos} selected={current.id} aulasPorDia={book.regras.aulasPorDia}
                schedule={hub.horario} events={hub.agenda.events} history={book.faltas} preferredDate={recentDate} onSave={addAbsence} />
              <div className="quick-foot"><CalendarDays size={17} />{book.regras.aulasPorDia} aulas por dia · {DIAS_POR_SEMANA} dias por semana</div>
            </aside>
          </div>
        </> : <section className="card"><Empty title="Sua turma está vazia" text="Cadastre um aluno para registrar e acompanhar as faltas." /></section> :
          view === 'class' ? <div className="class-layout"><ClassView rows={students} filter={filter} setFilter={setFilter} minimum={book.regras.minimoPercentual}
            onEdit={student => setDialog({ type: 'student', student })} onDelete={student => setDialog({ type: 'delete-student', student })}
            onOpen={id => { setSelected(id); setView('mine') }} /></div> :
          view === 'schedule' ? <ScheduleView key={formVersion} schedule={hub.horario} turma={book.turma} onChange={(value,turma) => {
            if (!saveModule('horario', value, 'Horário da turma salvo.', turma)) throw new Error('Não foi possível salvar o horário.')
          }} /> :
          view === 'agenda' ? <AgendaView key={formVersion} data={hub.agenda} onChange={data => saveModule('agenda', data, 'Agenda atualizada.')} /> :
          current ? <GradesView key={current.id + ':' + formVersion} studentName={current.nome}
            data={Object.hasOwn(hub.notas,current.id) ? hub.notas[current.id] : ungraded}
            onChange={data => saveModule('notas', { ...hub.notas, [current.id]:data }, 'Boletim atualizado.')} /> :
          <section className="card"><Empty title="Sem alunos para exibir" text="Cadastre um aluno para registrar notas." /></section>}
        <footer className="bottom"><span>2ª Série · Frequência escolar</span><span>Planejamento com base na carga anual informada.</span></footer>
      </main>
    </div>
    <input ref={fileInput} type="file" hidden accept=".json,.csv,application/json,text/csv" onChange={importFile} />
    {noticeView}
    {dialog?.type === 'student' && <Modal title={dialog.student ? 'Editar aluno' : 'Novo aluno'} subtitle={'Turma ' + book.turma + ' · 2ª Série'} close={close}>
      <form className="fields" onSubmit={e => saveStudent(e, dialog.student)}>
        <label>Nome do aluno<input name="nome" maxLength={100} required defaultValue={dialog.student?.nome} placeholder="Nome completo" autoFocus /></label>
        <label>Total de aulas no ano <small>Opcional</small><input name="totalAulasAno" type="number" min={1} max={10000} step={1} defaultValue={dialog.student?.totalAulasAno}
          placeholder={String(book.regras.totalAulasAno)} /><span className="field-help">Deixe em branco para usar as {num(book.regras.totalAulasAno)} aulas da turma.</span></label>
        {notice?.error && <p className="form-error" role="alert">{notice.text}</p>}
        <div className="form-actions"><button type="button" className="btn secondary" onClick={close}>Cancelar</button><button className="btn primary">Salvar aluno</button></div>
      </form></Modal>}
    {dialog?.type === 'settings' && <Modal title="Configurações da turma" subtitle="Ajuste o calendário e a frequência mínima conforme o boletim." close={close}>
      <form className="fields" onSubmit={saveSettings}>
        <label>Número ou nome da turma<input name="turma" maxLength={40} required defaultValue={book.turma} autoFocus /></label>
        <label>Total de aulas no ano<input name="totalAulasAno" type="number" min={1} max={10000} step={1} required defaultValue={book.regras.totalAulasAno} />
          <span className="field-help">Ex.: 1.200 aulas para 200 dias de 6 aulas. Não altera totais individuais.</span></label>
        <div className="form-pair">
          <label>Frequência mínima (%)<input name="minimoPercentual" type="number" min={0} max={100} step="any" required defaultValue={book.regras.minimoPercentual} /></label>
          <label>Aulas por dia<input name="aulasPorDia" type="number" min={1} max={24} step={1} required defaultValue={book.regras.aulasPorDia} /></label>
        </div>
        {notice?.error && <p className="form-error" role="alert">{notice.text}</p>}
        <div className="form-actions"><button type="button" className="btn secondary" onClick={close}>Cancelar</button><button className="btn primary">Salvar regras</button></div>
      </form></Modal>}
    {dialog?.type === 'edit-absence' && <Modal title="Editar falta" subtitle="Altere os dados deste lançamento no histórico." close={close}>
      <AbsenceForm students={book.alunos} selected={dialog.absence.alunoId} aulasPorDia={book.regras.aulasPorDia} existing={dialog.absence}
        schedule={hub.horario} events={hub.agenda.events} history={book.faltas} feedback={notice?.error ? notice.text : undefined}
        onCancel={close} onSave={values => commit({ ...book, versao: 2, hub, faltas: book.faltas.map(f => f.id === dialog.absence.id ? { id: f.id, ...values } : f) }, 'Falta atualizada.')} />
    </Modal>}
    {(dialog?.type === 'delete-student' || dialog?.type === 'delete-absence') && <Modal
      title={dialog.type === 'delete-student' ? 'Excluir ' + dialog.student.nome + '?' : 'Excluir este lançamento?'}
      subtitle={dialog.type === 'delete-student' ? 'As faltas e notas desse aluno também serão excluídas. Esta ação não pode ser desfeita.' : 'O histórico e a frequência serão recalculados.'} close={close}>
      <div className="form-actions modal-actions"><button className="btn secondary" onClick={close} autoFocus>Cancelar</button><button className="btn danger" onClick={() => {
        if (dialog.type === 'delete-student') commit({ ...book, versao: 2,
          hub: { ...hub, notas:Object.fromEntries(Object.entries(hub.notas).filter(([id]) => id !== dialog.student.id)) },
          alunos: book.alunos.filter(a => a.id !== dialog.student.id),
          faltas: book.faltas.filter(f => f.alunoId !== dialog.student.id) }, 'Aluno excluído.')
        else commit({ ...book, faltas: book.faltas.filter(f => f.id !== dialog.absence.id) }, 'Falta excluída.')
      }}>Confirmar exclusão</button></div>
    </Modal>}
    {dialog?.type === 'backup' && <Modal title="Backup de dados" subtitle="Exporte ou restaure os dados do Hub: alunos, faltas, grade, agenda e notas." close={close}>
      <div className="backup-body">
        <div className="backup-stats"><strong>{num(book.alunos.length)} alunos · {num(book.faltas.length)} lançamentos</strong><span>Turma {book.turma} · Mínimo {shortPct(book.regras.minimoPercentual)}</span></div>
        <div className="form-pair"><button className="btn secondary" onClick={() => exportFile('json')}><ArrowDownToLine size={17} />Exportar JSON</button><button className="btn secondary" onClick={() => exportFile('csv')}><ArrowDownToLine size={17} />Exportar CSV</button></div>
        <button className="btn primary" onClick={() => fileInput.current?.click()}><ArrowUpFromLine size={17} />Importar JSON ou CSV</button>
        <p className="field-help">A importação substitui os dados locais somente após confirmação. Use o CSV exportado pelo app como modelo.</p>
        {notice && !notice.error && <p role="status" className="field-help">{notice.text}</p>}
      </div></Modal>}
    {dialog?.type === 'import' && <Modal title="Restaurar backup?" subtitle={'O arquivo ' + dialog.filename + ' substitui todos os dados atuais do Hub.'} close={close}>
      <div className="backup-body"><div className="backup-stats"><strong>Turma {dialog.book.turma}</strong><span>{num(dialog.book.alunos.length)} alunos · {num(dialog.book.faltas.length)} lançamentos</span></div>
        <div className="form-actions"><button className="btn secondary" onClick={() => setDialog({ type: 'backup' })} autoFocus><ArrowLeft size={16} />Voltar</button>
          <button className="btn primary" onClick={() => {
            setSelected(dialog.book.alunos[0]?.id ?? '')
            setRecentDate(undefined)
            setFormVersion(n => n + 1)
            commit(dialog.book, 'Backup restaurado.')
          }}>Substituir dados</button></div></div>
    </Modal>}
  </div>
}
