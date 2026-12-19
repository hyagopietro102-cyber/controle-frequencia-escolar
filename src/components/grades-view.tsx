'use client'

import { BarChart3, BookOpen, Calculator, CircleHelp, Plus, Pencil, Settings2, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { PERIOD_LABELS, readGrades, simulateGrade, summarizeGrade } from '@/lib/grades'
import type { GradeBook, GradeScores, GradeSubject, PeriodWeights } from '@/lib/grades'
import { Empty, Metric, PanelHead } from './views'
import './grades.css'

const indexes = [0, 1, 2] as const
const gradeNumber = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 2 })
const plainNumber = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })
const format = (value: number | null) => value === null ? '—' : gradeNumber.format(value)
const trimOrNull = (value: FormDataEntryValue | null) =>
  typeof value === 'string' && value.trim() ? Number(value.trim().replace(',', '.')) : null
const notesKey = (subject: GradeSubject, weights: PeriodWeights) => [subject.id, ...subject.scores, ...weights].join('|')
const isBelow = (value: number, target: number) => value + 1e-9 < target

function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return <dialog className="grades-dialog" ref={ref} aria-labelledby="grades-dialog-title" onCancel={event => { event.preventDefault(); close() }} onClick={event => {
    if (event.target === event.currentTarget) close()
  }}>
    <div className="modal-inner">
      <header className="modal-head"><h2 id="grades-dialog-title">{title}</h2><button className="icon-btn" type="button" onClick={close} aria-label="Fechar boletim"><X size={18} /></button></header>
      {children}
    </div>
  </dialog>
}

type Editor = { mode: 'subject'; subject?: GradeSubject } | { mode: 'settings' } | { mode: 'delete'; subject: GradeSubject }

function GradeSimulation({ subject, weights, target }: { subject: GradeSubject; weights: PeriodWeights; target: number }) {
  const [notes, setNotes] = useState<[string, string, string]>(['', '', ''])
  const [hypotheticalWeights, setHypotheticalWeights] = useState<[string, string, string]>(() => [String(weights[0]), String(weights[1]), String(weights[2])])
  const overrides: GradeScores = [trimOrNull(notes[0]), trimOrNull(notes[1]), trimOrNull(notes[2])]
  const draftWeights: PeriodWeights = [Number(hypotheticalWeights[0]), Number(hypotheticalWeights[1]), Number(hypotheticalWeights[2])]
  const valid = overrides.every(note => note === null || Number.isFinite(note) && note >= 0 && note <= 10) &&
    draftWeights.every(weight => Number.isFinite(weight) && weight >= 0.01 && weight <= 100)
  const saved = summarizeGrade(subject.scores, weights)
  const simulation = valid ? simulateGrade(subject.scores, overrides, draftWeights, target) : null
  const diff = simulation?.final != null && saved.final != null ? simulation.final - saved.final : null
  return <div className="grades-content">
    <div className="grades-sim-notes fields">
      {indexes.map(index => <div className="grades-sim-period" key={index}>
        <p>{PERIOD_LABELS[index]}</p>
        <label>Nota hipotética<input type="number" inputMode="decimal" min={0} max={10} step="any" value={notes[index]}
          aria-label={'Nota hipotética do ' + PERIOD_LABELS[index]} placeholder={subject.scores[index] === null ? 'Não lançada' : format(subject.scores[index])}
          onChange={event => { const value = event.target.value; setNotes(current => current.map((note, i) => i === index ? value : note) as [string, string, string]) }} /></label>
        <label>Peso hipotético<input type="number" inputMode="decimal" min={0.01} max={100} step="any" value={hypotheticalWeights[index]}
          aria-label={'Peso hipotético do ' + PERIOD_LABELS[index]}
          onChange={event => { const value = event.target.value; setHypotheticalWeights(current => current.map((weight, i) => i === index ? value : weight) as [string, string, string]) }} /></label>
      </div>)}
    </div>
    <div className="grades-sim-result" aria-live="polite">
      {simulation ? <>
        <div className="grades-comparison"><div><small>{saved.final !== null ? 'Média final registrada' : 'Média registrada · parcial'}</small><strong>{format(saved.average)}</strong></div>
          <div><small>{simulation.final !== null ? 'Média final projetada' : 'Projeção parcial'}</small>
            <strong className={simulation.average === null ? '' : isBelow(simulation.average, target) ? 'warn' : 'good'}>{format(simulation.average)}</strong></div></div>
        <p>{simulation.final !== null
          ? (isBelow(simulation.final, target) ? 'A projeção fica abaixo da meta de ' : 'A projeção atinge a meta de ') + format(target) + '.'
          : simulation.required !== null && simulation.possible
            ? 'Média ponderada necessária nos trimestres em aberto: ' + format(simulation.required) + '.'
            : 'Mesmo com nota 10 nos trimestres em aberto, este cenário não atinge a meta.'}
          {diff !== null && Math.abs(diff) > 1e-9 ? ' Impacto sobre a média final registrada: ' + (diff > 0 ? '+' : '−') + format(Math.abs(diff)) + ' ponto(s).' : ''}</p>
      </> : <p className="form-error">Use notas de 0 a 10 e pesos de 0,01 a 100.</p>}
    </div>
    <div className="grades-sim-foot"><small><CircleHelp size={15} /> Campos de nota vazios usam a nota registrada, se houver.</small>
      <button type="button" className="btn secondary" onClick={() => { setNotes(['', '', '']); setHypotheticalWeights([String(weights[0]), String(weights[1]), String(weights[2])]) }}>Limpar simulação</button></div>
  </div>
}

export function GradesView({ data, onChange, studentName }: { data: GradeBook; onChange: (data: GradeBook) => void; studentName: string }) {
  const [editor, setEditor] = useState<Editor | null>(null)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState('')
  const selectedSubject = data.subjects.find(subject => subject.id === selected) ?? data.subjects[0]
  const rows = data.subjects.map(subject => ({ ...subject, ...summarizeGrade(subject.scores, data.weights) }))
  const completed = rows.filter(row => row.final !== null).length
  const below = rows.filter(row => row.average !== null && isBelow(row.average, data.target)).length
  const close = () => { setEditor(null); setError('') }
  const open = (state: Editor) => { setError(''); setEditor(state) }
  function save(next: GradeBook) {
    try { onChange(readGrades(next)); close() }
    catch (error) { setError(error instanceof Error ? error.message : 'Não foi possível salvar.') }
  }

  function saveSubject(event: FormEvent<HTMLFormElement>, original?: GradeSubject) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    const subject: GradeSubject = {
      id: original?.id ?? crypto.randomUUID(),
      name: String(values.get('name') ?? ''),
      scores: [trimOrNull(values.get('score0')), trimOrNull(values.get('score1')), trimOrNull(values.get('score2'))],
    }
    const subjects = original ? data.subjects.map(item => item.id === original.id ? subject : item) : [...data.subjects, subject]
    save({ ...data, subjects })
  }

  function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    const target = trimOrNull(values.get('target'))
    const weights: PeriodWeights = [0, 1, 2].map(index => trimOrNull(values.get('weight' + index)) ?? NaN) as PeriodWeights
    if (target === null) { setError('Informe a meta de nota.'); return }
    save({ ...data, target, weights })
  }

  return <div className="grades-view">
    <section className="grades-overview" aria-label="Indicadores do boletim">
      <Metric title="Disciplinas" icon={<BookOpen size={18} />} value={data.subjects.length} note={completed + ' com média final'} />
      <Metric title="Abaixo da meta" icon={<BarChart3 size={18} />} value={below} note="Inclui médias parciais" />
      <Metric title="Meta de nota" icon={<Settings2 size={18} />} value={format(data.target)}
        note={'Pesos: ' + data.weights.map(weight => plainNumber.format(weight)).join(' · ')} tone="featured" />
    </section>
    <section className="card">
      <PanelHead icon={<BookOpen size={19} />} title={'Boletim de ' + studentName} subtitle="Notas de 0 a 10. A média final só aparece quando os três trimestres estão preenchidos."
        action={<div className="grades-actions"><button type="button" className="btn secondary" onClick={() => open({ mode: 'settings' })}><Settings2 size={16} /> Meta e pesos</button>
          <button type="button" className="btn primary" onClick={() => open({ mode: 'subject' })}><Plus size={17} /> Nova disciplina</button></div>} />
      {rows.length === 0 ? <Empty title="Nenhuma disciplina lançada" text="Adicione uma disciplina para registrar as notas e testar cenários." /> :
        <div className="table-wrap" role="region" aria-label="Notas por trimestre" tabIndex={0}>
          <table className="grades-table">
            <thead><tr><th>Disciplina</th>{PERIOD_LABELS.map(label => <th key={label}>{label}</th>)}<th>Média final</th><th className="right">Ações</th></tr></thead>
            <tbody>{rows.map(row => <tr key={row.id}><th scope="row">{row.name}</th>
              {row.scores.map((score, index) => <td key={index}>{format(score)}</td>)}
              <td><strong className={row.average !== null && isBelow(row.average, data.target) ? 'warn' : row.final !== null ? 'good' : ''}>{format(row.final)}</strong>
                {row.final === null && row.average !== null && <small className={'grades-partial' + (isBelow(row.average, data.target) ? ' warn' : '')}>Parcial: {format(row.average)}</small>}
                {row.average !== null && isBelow(row.average, data.target) && <small className="grades-partial warn">Abaixo da meta</small>}</td>
              <td><div className="row-actions"><button className="icon-btn" type="button" aria-label={'Editar disciplina ' + row.name} onClick={() => open({ mode: 'subject', subject: row })}><Pencil size={16} /></button>
                <button className="icon-btn destructive" type="button" aria-label={'Excluir disciplina ' + row.name} onClick={() => open({ mode: 'delete', subject: row })}><Trash2 size={16} /></button></div></td>
            </tr>)}</tbody>
          </table>
        </div>}
    </section>

    <section className="card">
      <PanelHead icon={<Calculator size={19} />} title="Simulador de notas" subtitle="Teste notas futuras e pesos. Nada aqui altera o boletim."
        action={selectedSubject && <label className="filter grades-filter"><span>Disciplina da simulação</span><select value={selectedSubject.id} onChange={event => setSelected(event.target.value)}>{data.subjects.map(subject => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select></label>} />
      {selectedSubject ? <GradeSimulation key={notesKey(selectedSubject, data.weights)} subject={selectedSubject} weights={data.weights} target={data.target} /> :
        <Empty title="Sem disciplina para simular" text="Cadastre pelo menos uma disciplina no boletim." />}
    </section>
    {editor && <Modal title={editor.mode === 'settings' ? 'Meta e pesos do boletim' : editor.mode === 'delete' ? 'Excluir disciplina' : editor.subject ? 'Editar disciplina' : 'Nova disciplina'} close={close}>
      {editor.mode === 'delete' ? <div className="grades-form">
        <p>Excluir <strong>{editor.subject.name}</strong> e suas notas deste boletim?</p>
        <div className="form-actions"><button type="button" className="btn secondary" onClick={close} autoFocus>Cancelar</button>
          <button type="button" className="btn danger" onClick={() => save({ ...data, subjects: data.subjects.filter(subject => subject.id !== editor.subject.id) })}>Excluir disciplina</button></div>
        {error && <p role="alert" className="form-error">{error}</p>}
      </div> : <form className="fields grades-form" onSubmit={event => editor.mode === 'settings' ? saveSettings(event) : saveSubject(event, editor.subject)}>
        {editor.mode === 'settings' ? <>
          <label>Meta de nota<input type="number" inputMode="decimal" min={0} max={10} step="any" required name="target" defaultValue={data.target} autoFocus /></label>
          <p className="grades-help">Pesos iguais calculam a média simples. Alterações valem para todas as disciplinas deste boletim.</p>
          <div className="grades-form-grid">{indexes.map(index => <label key={index}>Peso do {PERIOD_LABELS[index]}<input type="number" inputMode="decimal" min={0.01} max={100} step="any" name={'weight' + index} defaultValue={data.weights[index]} required /></label>)}</div>
        </> : <>
          <label>Nome da disciplina<input name="name" required maxLength={100} defaultValue={editor.subject?.name} placeholder="Ex.: Matemática" autoFocus /></label>
          <p className="grades-help">Deixe em branco os trimestres que ainda não têm nota. Para remover uma nota lançada, apague o campo.</p>
          <div className="grades-form-grid">{indexes.map(index => <label key={index}>{PERIOD_LABELS[index]}<input type="number" inputMode="decimal" min={0} max={10} step="any" name={'score' + index} defaultValue={editor.subject?.scores[index] ?? ''} placeholder="Não lançada" /></label>)}</div>
        </>}
        {error && <p role="alert" className="form-error">{error}</p>}
        <div className="form-actions"><button type="button" className="btn secondary" onClick={close}>Cancelar</button><button type="submit" className="btn primary">{editor.mode === 'settings' ? 'Salvar meta e pesos' : 'Salvar disciplina'}</button></div>
      </form>}
    </Modal>}
  </div>
}
