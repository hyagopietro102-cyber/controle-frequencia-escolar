'use client'

import { Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import type { Absence, Student } from '@/lib/attendance'
import type { AgendaEvent } from '@/lib/agenda'
import { daySchedule, normalized, calendarDate, type SchoolSchedule } from '@/lib/schedule'

type Mode = 'full' | 'slots' | 'manual'
function makeDate() {
  const now = new Date()
  return new Date(+now - now.getTimezoneOffset() * 60_000).toISOString().slice(0,10)
}

export function AbsenceForm({ students, selected, aulasPorDia, existing, onSave, onCancel, schedule, events, history, preferredDate, feedback }: {
  students: Student[]; selected: string; aulasPorDia: number; existing?: Absence;
  onSave: (values: Omit<Absence, 'id'>) => void; onCancel?: () => void;
  schedule: SchoolSchedule; events: AgendaEvent[]; history: Absence[]; preferredDate?: string; feedback?: string
}) {
  const [mode, setMode] = useState<Mode>(() => existing ? existing.periodos ? 'slots' : 'manual' : 'full')
  const [data, setDate] = useState(existing?.data ?? preferredDate ?? makeDate())
  const [alunoId, setAluno] = useState(existing?.alunoId ?? selected)
  const [checked, setChecked] = useState(existing?.periodos?.map(x => x.numero) ?? [])
  const [error, setError] = useState('')
  const day = daySchedule(schedule, data)
  const sameOriginal = existing?.data === data && existing.alunoId === alunoId
  const originalSlots = sameOriginal ? existing?.periodos : undefined
  const canUseSlots = day.disponivel || !!originalSlots?.length
  const hasSchedule = schedule.A.some(col => col.some(Boolean)) || schedule.B.some(col => col.some(Boolean))
  const holiday = !sameOriginal && day.fechado && (hasSchedule || schedule.excecoes.some(x => x.data === data))
  const activeMode = mode === 'slots' && !canUseSlots ? 'full' : mode
  const slots = Array.from({length:6}, (_, i) => originalSlots?.find(s => s.numero === i + 1)
    ?? day.periodos[i] ?? { numero:i+1, disciplina:'' })
  const useGrade = canUseSlots && (activeMode === 'slots' || activeMode === 'full')
  const chosen = useGrade ? (activeMode === 'full' ? slots : slots.filter(s => checked.includes(s.numero))) : []
  const missed = new Set(history.filter(x => x.alunoId === alunoId && x.data === data).flatMap(x => x.periodos?.map(p => normalized(p.disciplina)).filter(Boolean) ?? []))
  const pending = events.filter(x => x.dataHora.slice(0,10) === data && x.status !== 'Concluído' && missed.has(normalized(x.disciplina)))
    .toSorted((a,b) => a.dataHora.localeCompare(b.dataHora))
  const periodText = 'Dia inteiro (' + (canUseSlots ? slots.length : aulasPorDia) + ' aulas)'
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (holiday) { setError('Esta data está marcada como dia sem aula.'); return }
    const form = new FormData(e.currentTarget)
    const aulas = activeMode === 'manual' ? Number(form.get('aulas')) : useGrade ? chosen.length : aulasPorDia
    if (useGrade && !chosen.length) { setError('Marque pelo menos uma aula da grade.'); return }
    if (!students.some(a => a.id === alunoId) || !calendarDate(data) || !Number.isInteger(aulas) || aulas < 1 || aulas > 10000) {
      setError('Confira o aluno, a data e o número de aulas.'); return
    }
    setError('')
    onSave({ alunoId, data, aulas, detalhe: String(form.get('detalhe') ?? '').trim(), abonada: form.has('abonada'),
      ...(useGrade ? {periodos:chosen} : {}) })
  }

  return <>
    <form className="fields" onSubmit={submit}>
      <label>Aluno<select name="alunoId" required value={alunoId} onChange={e => { setAluno(e.target.value); if (existing) setChecked([]); setError('') }}>
        {students.map(a => <option key={a.id} value={a.id}>{a.nome}</option>)}</select></label>
      <div className="form-pair">
        <label>Data<input type="date" name="data" value={data} onChange={e => { setDate(e.target.value); setChecked([]); setError('') }} required /></label>
        <label>Aulas<select aria-label="Modo de lançamento" value={activeMode} onChange={e => { setMode(e.target.value as Mode); setError('') }}>
          <option value="full">{periodText}</option><option value="manual">Valor manual</option>{canUseSlots && <option value="slots">Por aula da grade</option>}</select></label>
      </div>
      {holiday && <p className="warning" role="status">{day.motivo}. Nenhum lançamento disponível.</p>}
      {!holiday && canUseSlots && <fieldset className="grade-periods">
        <legend>Aulas da Semana {day.semana}</legend>
        {slots.map(slot => <label key={slot.numero}>
          <input type="checkbox" checked={useGrade && chosen.some(x => x.numero === slot.numero)} disabled={activeMode === 'manual'}
            onChange={e => {
              const old = activeMode === 'full' ? slots.map(x => x.numero) : checked
              const next = e.target.checked ? [...new Set([...old,slot.numero])] : old.filter(i => i !== slot.numero)
              setMode('slots'); setChecked(next); setError('')
            }} />
          <span className="slot-num">{slot.numero}ª</span>{slot.disciplina || 'Sem disciplina definida'}
        </label>)}
      </fieldset>}
      {activeMode === 'manual' && <label>Quantidade de aulas<input type="number" name="aulas" min={1} max={10000} step={1} required defaultValue={existing?.aulas ?? aulasPorDia} /></label>}
      <label>Disciplina ou motivo <small>Opcional</small><input name="detalhe" maxLength={250} defaultValue={existing?.detalhe ?? ''} placeholder="Ex.: Matemática ou consulta médica" /></label>
      <label className="check"><input type="checkbox" name="abonada" defaultChecked={existing?.abonada} />
        <span>Abonada <small>Não entra no cálculo de frequência.</small></span></label>
      {(error || feedback) && <p role="alert" className="form-error">{error || feedback}</p>}
      <div className="form-actions">{onCancel && <button type="button" className="btn secondary" onClick={onCancel}>Cancelar</button>}
        <button className="btn primary" type="submit" disabled={holiday}>{!existing && <Plus size={17} />}{existing ? 'Salvar alterações' : 'Registrar falta'}</button></div>
    </form>
    {!existing && <section className="missed-card" aria-label="Pendências Pós-Falta">
      <h3>Pendências Pós-Falta</h3>
      {pending.length ? <ul>{pending.map(event => <li key={event.id}><strong>{event.titulo}</strong>{event.tipo} · {event.disciplina} · {event.dataHora.slice(11,16)}</li>)}</ul> :
        <p>{missed.size ? 'Nenhuma atividade pendente nessa data para as disciplinas registradas.' : 'Registre as aulas perdidas para cruzar com a agenda da data.'}</p>}
    </section>}
  </>
}
