'use client'

import { CalendarClock, CalendarOff, CircleAlert, FileUp, Save } from 'lucide-react'
import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { calendarDate, isMonday, parseSchedule, WEEKDAYS, SLOTS, type SchoolSchedule, type ScheduleException, type Week } from '@/lib/schedule'
import { parseScheduleText, type GradePreview } from '@/lib/schedule-parser'
import { day, Empty, PanelHead } from './views'

type ImportKind = 'pdf' | 'texto'

export function ScheduleView({ schedule, turma, onChange }: {
  schedule: SchoolSchedule; turma: string; onChange: (schedule: SchoolSchedule, turma: string) => void
}) {
  const [draft, setDraft] = useState(schedule)
  const [targetClass, setTargetClass] = useState(turma)
  const [week, setWeek] = useState<Week>('A')
  const [source, setSource] = useState('')
  const [text, setText] = useState('')
  const [textOpen, setTextOpen] = useState(false)
  const [candidates, setCandidates] = useState<GradePreview[]>([])
  const [candidate, setCandidate] = useState(0)
  const [note, setNote] = useState<{ message: string; error?: boolean } | null>(null)
  const [loading, setLoading] = useState(false)
  const [exception, setException] = useState<ScheduleException>({ data: '', tipo: 'Sem aula', motivo: '' })
  const file = useRef<HTMLInputElement>(null)

  function applyCandidate(results: GradePreview[], index: number, kind: ImportKind, chosenWeek = week) {
    const selected = results[index]
    setCandidate(index)
    if (!selected) return
    setDraft(old => ({ ...old, [chosenWeek]: selected.cells, ...(chosenWeek === 'B' ? { alternar: true } : {}) }))
    if (/^\d{2,4}[A-Z]?$/i.test(selected.turma)) setTargetClass(selected.turma)
    setNote({ message: selected.found + ' células encontradas via ' + (kind === 'pdf' ? 'PDF' : 'texto') +
      '. Confira a turma e revise as células antes de salvar.' })
  }
  async function choosePdf(e: ChangeEvent<HTMLInputElement>) {
    const selected = e.currentTarget.files?.[0]
    e.currentTarget.value = ''
    if (!selected) return
    setLoading(true)
    setCandidates([])
    setSource('')
    try {
      const { readSchedulePdf } = await import('@/lib/pdf-schedule')
      const results = await readSchedulePdf(selected)
      if (!results.length) {
        setTextOpen(true)
        throw new Error('Não encontrei uma grade com texto selecionável. PDFs escaneados não passam por OCR; cole o horário como texto ou preencha a matriz.')
      }
      setSource(selected.name)
      setCandidates(results)
      const match = results.findIndex(x => x.turma === turma)
      applyCandidate(results, Math.max(match, 0), 'pdf')
    } catch (err) {
      setTextOpen(true)
      setNote({ message: err instanceof Error ? err.message : 'Não foi possível ler o PDF.', error: true })
    } finally { setLoading(false) }
  }
  function previewText() {
    const results = parseScheduleText(text)
    if (!results.length) {
      setNote({ message: 'Use uma linha por aula e separe os cinco dias por ponto e vírgula ou tabulação.', error: true }); return
    }
    setSource('Texto colado')
    setCandidates(results)
    const match = results.findIndex(x => x.turma === turma)
    applyCandidate(results, Math.max(match,0), 'texto')
  }
  function cell(d: number, p: number, value: string) {
    setDraft(old => ({ ...old, [week]: old[week].map((col, i) => i === d ? col.map((entry, j) => j === p ? value : entry) : col) }))
  }
  function saveGrade() {
    try {
      if (!targetClass.trim()) throw new Error('Informe a turma antes de salvar.')
      if (!isMonday(draft.inicioSemanaA)) throw new Error('Escolha uma segunda-feira para iniciar a Semana A.')
      onChange(parseSchedule(draft), targetClass.trim())
      setNote({ message: 'Grade e calendário salvos.' })
    } catch (err) { setNote({ message: err instanceof Error ? err.message : 'Confira a grade.', error: true }) }
  }
  function addException(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!calendarDate(exception.data)) { setNote({ message: 'Informe uma data válida.', error: true }); return }
    setDraft(old => ({ ...old, excecoes: [...old.excecoes.filter(x => x.data !== exception.data), exception].sort((a,b) => a.data.localeCompare(b.data)) }))
    setException({ data: '', tipo: 'Sem aula', motivo: '' })
    setNote({ message: 'Exceção atualizada na prévia. Use Salvar grade para aplicar.' })
  }
  const feedback = note && <p className={note.error ? 'warning' : 'insight'} role={note.error ? 'alert' : 'status'}>
    <CircleAlert size={16} />{note.message}</p>

  return <div className="hub-layout">
    <section className="card">
      <PanelHead icon={<CalendarClock size={19} />} title="Grade semanal" subtitle="Importe o PDF e confirme cada aula antes de usar o horário."
        action={<button type="button" className="btn primary" disabled={loading} onClick={() => file.current?.click()}><FileUp size={17} />{loading ? 'Lendo PDF…' : 'Importar PDF'}</button>} />
      <div className="hub-body fields">
        <input hidden ref={file} type="file" accept="application/pdf,.pdf" onChange={choosePdf} />
        <div className="hub-grid-2">
          <label>Confirmar turma<input value={targetClass} onChange={e => setTargetClass(e.target.value)} maxLength={40} /></label>
          <label>Semana em edição<select value={week} onChange={e => setWeek(e.target.value as Week)}><option value="A">Semana A</option><option value="B">Semana B</option></select></label>
        </div>
        {source && <p className="field-help">Origem: {source}{candidates[candidate]?.turma ? ' · Turma detectada: ' + candidates[candidate].turma : ' · Confirme a turma manualmente.'}</p>}
        {candidates.length > 1 && <label>Grade encontrada<select value={candidate} onChange={e => applyCandidate(candidates, Number(e.target.value), source === 'Texto colado' ? 'texto' : 'pdf')}>
          {candidates.map((item, index) => <option key={index} value={index}>{item.turma || 'Turma não identificada'}{item.page ? ' · Página ' + item.page : ''} · Grade {index + 1}</option>)}</select></label>}
        <div className="flex flex-wrap gap-2"><button className="btn secondary" type="button" aria-expanded={textOpen} onClick={() => setTextOpen(!textOpen)}>{textOpen ? 'Ocultar campo de texto' : 'Colar horário em texto'}</button></div>
        {textOpen && <div className="hub-inset fields">
          <label>Horário em texto<textarea rows={5} value={text} maxLength={20000} onChange={e => setText(e.target.value)}
            placeholder={'Turma 205\nMatemática;Português;História;Inglês;Geografia'} /></label>
          <p className="field-help">Uma linha por aula, com segunda a sexta em ordem. Separe por ponto e vírgula ou tabulação.</p>
          <button type="button" className="btn secondary justify-self-start" onClick={previewText}>Gerar prévia do texto</button>
        </div>}
        {!draft[week].some(col => col.some(Boolean)) && <div className="hub-inset"><Empty title="Nenhuma disciplina nesta semana" text="Importe ou digite as aulas diretamente na matriz abaixo." /></div>}
        <p className="field-help">No celular, deslize a matriz para ver os outros dias.</p>
        <div className="table-wrap schedule-grid" role="region" aria-label="Prévia editável da grade semanal" tabIndex={0}>
          <table><thead><tr><th scope="col">Aula</th>{WEEKDAYS.map(d => <th key={d} scope="col">{d}</th>)}</tr></thead>
            <tbody>{Array.from({length:SLOTS}, (_,p) => <tr key={p}><th scope="row">{p+1}ª</th>{WEEKDAYS.map((d,i) =>
              <td key={d}><input aria-label={d + ', aula ' + (p+1)} maxLength={90} value={draft[week][i][p]}
                onChange={e => cell(i,p,e.target.value)} placeholder="Sem disciplina" /></td>)}</tr>)}</tbody>
          </table>
        </div>
        <div className="hub-inset fields">
          <label className="check"><input type="checkbox" checked={draft.alternar} onChange={e => setDraft({ ...draft, alternar:e.target.checked })} />
            <span>Alternar Semanas A/B<small>Desligado: o horário usa Semana A, salvo exceções.</small></span></label>
          {draft.alternar && <label>Segunda-feira de início da Semana A<input type="date" value={draft.inicioSemanaA}
            onChange={e => setDraft({ ...draft, inicioSemanaA:e.target.value })} /></label>}
        </div>
        {feedback}
        <button type="button" className="btn primary justify-self-end" onClick={saveGrade}><Save size={16} />Salvar grade</button>
      </div>
    </section>
    <section className="card">
      <PanelHead icon={<CalendarOff size={19} />} title="Exceções do calendário" subtitle="Marque feriados e dias sem aula ou troque a semana de uma data." />
      <div className="hub-body">
        <form className="fields" onSubmit={addException}>
          <div className="hub-grid-2">
            <label>Data da exceção<input required type="date" value={exception.data} onChange={e => setException({ ...exception, data:e.target.value })} /></label>
            <label>Regra da exceção<select value={exception.tipo} onChange={e => setException({ ...exception, tipo:e.target.value as ScheduleException['tipo'] })}>
              <option>Sem aula</option><option value="A">Forçar Semana A</option><option value="B">Forçar Semana B</option></select></label>
          </div>
          <label>Motivo<input maxLength={120} value={exception.motivo} onChange={e => setException({ ...exception, motivo:e.target.value })} placeholder="Ex.: feriado municipal" /></label>
          <div className="form-actions"><button className="btn secondary">Adicionar à prévia</button><button type="button" className="btn primary" onClick={saveGrade}>Salvar calendário e grade</button></div>
        </form>
        {!draft.excecoes.length ? <Empty title="Sem exceções" text="O app segue o calendário semanal padrão." /> :
          <ul className="hub-list">{draft.excecoes.map(x => <li key={x.data}>
            <span><strong>{day(x.data)}</strong> · {x.tipo === 'Sem aula' ? x.tipo : 'Semana ' + x.tipo}{x.motivo ? ' · ' + x.motivo : ''}</span>
            <span className="flex flex-wrap gap-1"><button className="btn secondary" type="button" onClick={() => setException(x)}>Editar</button>
              <button className="btn secondary" type="button" onClick={() => { setDraft(old => ({ ...old, excecoes:old.excecoes.filter(i => i.data !== x.data) })); setNote({ message:'Exceção removida da prévia. Salve a grade para aplicar.' }) }}>Remover</button></span>
          </li>)}</ul>}
      </div>
    </section>
  </div>
}
