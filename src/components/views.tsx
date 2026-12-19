import { ArrowDown, ArrowUpRight, CalendarDays, ChartNoAxesColumnIncreasing, CircleCheck, Clock3, GraduationCap, History, Pencil, ShieldCheck, Trash2, Users } from 'lucide-react'
import type { Absence, Status, StudentRow } from '@/lib/attendance'
import { classSummary, STATUS, subjectAbsences } from '@/lib/attendance'
import type { ReactNode } from 'react'

const pt = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })
const percent = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const pct = (value: number) => percent.format(value) + '%'
export const shortPct = (value: number) => pt.format(value) + '%'
export const num = (value: number) => pt.format(value)
export const day = (value: string) => value.split('-').reverse().join('/')
export const statusColor = (status: Status) => ({ Seguro: 'good', Atenção: 'warn', Risco: 'bad' })[status]
export const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase()

export function Badge({ status }: { status: Status }) {
  return <span className={'badge ' + statusColor(status)}><i />{status}</span>
}
export function Metric({ title, icon, value, note, tone = '' }: {
  title: string; icon: ReactNode; value: ReactNode; note: string; tone?: string
}) {
  return <article className={'metric card ' + tone}><div className="metric-top"><span>{title}</span><span className="metric-icon">{icon}</span></div>
    <div className="metric-value">{value}</div><p>{note}</p></article>
}
export function PanelHead({ icon, title, subtitle, action }: {
  icon?: ReactNode; title: string; subtitle: string; action?: ReactNode
}) {
  return <header className="panel-head"><div className="flex min-w-0 items-start gap-3">{icon && <span className="panel-icon">{icon}</span>}
    <div><h2>{title}</h2><p>{subtitle}</p></div></div>{action}</header>
}
export function Empty({ title, text }: { title: string; text: string }) {
  return <div className="empty"><GraduationCap size={24} /><strong>{title}</strong><p>{text}</p></div>
}

export function Individual({ row, entries, onEdit, onDelete }: {
  row: StudentRow; entries: readonly Absence[]; onEdit: (f: Absence) => void; onDelete: (f: Absence) => void
}) {
  const progress = Math.min(100, Math.max(0, row.percentualFrequencia))
  const difference = row.percentualFrequencia - row.regras.minimoPercentual
  const tone = statusColor(row.status)
  const subjects = subjectAbsences(entries)
  const excused = entries.reduce((sum, f) => sum + (f.abonada ? f.aulas : 0), 0)
  return <>
    <section className="metric-grid" aria-label="Indicadores individuais">
      <Metric title="Frequência atual" icon={<ChartNoAxesColumnIncreasing size={18} />} value={pct(row.percentualFrequencia)}
        note={num(row.regras.totalAulasAno) + ' aulas previstas no ano'} tone="featured" />
      <Metric title="Total de faltas" icon={<CalendarDays size={18} />} value={num(row.totalFaltas)}
        note={num(excused) + ' aulas abonadas à parte'} />
      <Metric title="Faltas restantes" icon={<Clock3 size={18} />} value={<>{num(row.faltasRestantes)} <small>aulas</small></>}
        note={row.faltasRestantes < 0 ? num(Math.abs(row.faltasRestantes)) + ' aulas acima do limite' :
          num(row.diasRestantes) + (row.diasRestantes === 1 ? ' dia inteiro' : ' dias inteiros') + ' de margem'} />
      <Metric title="Status" icon={<ShieldCheck size={18} />} value={<Badge status={row.status} />}
        note={'Mínimo exigido: ' + shortPct(row.regras.minimoPercentual)} />
    </section>
    <section className="card journey">
      <PanelHead icon={<ArrowUpRight size={19} />} title="Sua margem de frequência" subtitle="Distância em relação ao mínimo exigido." />
      <div className="journey-body">
        <div className="journey-label"><span>Frequência atual</span><strong className={tone}>{pct(row.percentualFrequencia)}</strong></div>
        <div className="progress-rail" aria-hidden="true"><span className={'fill ' + tone} style={{ width: progress + '%' }} />
          <i style={{ left: row.regras.minimoPercentual + '%' }}/></div>
        <div className="journey-scale"><span>0%</span><span><i /> <span>Mínimo: {shortPct(row.regras.minimoPercentual)}</span></span><span>100%</span></div>
        <p className="insight"><CircleCheck size={16} />{Math.abs(difference) < 1e-8 ? 'Você está no mínimo exigido.' :
          <>{pct(Math.abs(difference)).replace('%',' p.p.')} {difference >= 0 ? 'acima' : 'abaixo'} do mínimo exigido.</>}</p>
      </div>
    </section>
    <section className="card history">
      <PanelHead icon={<History size={19} />} title="Histórico de faltas" subtitle="Edite ou exclua os lançamentos deste aluno." />
      {subjects.length > 0 && <div className="subject-summary"><strong>Faltas por disciplina</strong><span>{subjects.map(s =>
        <span className="sub-badge" key={s.nome}>{s.nome} · {num(s.aulas)}</span>)}</span></div>}
      {!entries.length ? <Empty title="Sem faltas registradas" text="Os lançamentos deste aluno vão aparecer aqui." /> :
        <div className="table-wrap" role="region" aria-label="Tabela rolável do histórico" tabIndex={0}><table><thead><tr><th>Data</th><th>Disciplina / motivo</th><th>Aulas</th><th>Situação</th><th className="right">Ações</th></tr></thead>
        <tbody>{entries.map(f => <tr key={f.id}><td>{day(f.data)}</td><td>{f.detalhe || (f.periodos ? 'Pela grade' : '—')}{f.periodos && <small className="field-help">{f.periodos.map(p => p.numero + 'ª ' + (p.disciplina || 'sem disciplina')).join(' · ')}</small>}</td><td>{num(f.aulas)}</td>
          <td><span className={'sub-badge ' + (f.abonada ? 'good' : '')}>{f.abonada ? 'Abonada' : 'Contabilizada'}</span></td>
          <td><div className="row-actions"><button className="icon-btn" aria-label={'Editar falta de ' + day(f.data)} onClick={() => onEdit(f)}><Pencil size={16} /></button>
            <button className="icon-btn destructive" aria-label={'Excluir falta de ' + day(f.data)} onClick={() => onDelete(f)}><Trash2 size={16} /></button></div></td>
        </tr>)}</tbody></table></div>}
    </section>
  </>
}

export function ClassView({ rows, minimum, filter, setFilter, onEdit, onDelete, onOpen }: {
  rows: StudentRow[]; minimum: number; filter: Status | 'Todos'; setFilter: (filter: Status | 'Todos') => void;
  onEdit: (row: StudentRow) => void; onDelete: (row: StudentRow) => void; onOpen: (id: string) => void
}) {
  const summary = classSummary(rows)
  const ordered = rows.toSorted((a, b) => b.percentualFrequencia - a.percentualFrequencia)
  const visible = filter === 'Todos' ? ordered : ordered.filter(r => r.status === filter)
  const flag = <span className="chart-legend"><i />Limite de {shortPct(minimum)}</span>
  return <>
    <section className="metric-grid" aria-label="Indicadores da turma">
      <Metric title="Média da turma" icon={<ChartNoAxesColumnIncreasing size={18} />} value={summary ? pct(summary.media) : '—'} note={num(rows.length) + ' alunos cadastrados'} tone="featured" />
      <Metric title="Mediana" icon={<Users size={18} />} value={summary ? pct(summary.mediana) : '—'} note="Valor central da turma" />
      <Metric title="Alunos em risco" icon={<ShieldCheck size={18} />} value={summary ? num(summary.risco) : '—'} note={'Abaixo de ' + shortPct(minimum)} />
      <Metric title="Menor / maior" icon={<ArrowDown size={18} />} value={<span className="extent">{summary ? shortPct(summary.menor) + ' / ' + shortPct(summary.maior) : '—'}</span>} note="Faixa de frequência" />
    </section>
    <section className="card">
      <PanelHead icon={<ChartNoAxesColumnIncreasing size={19} />} title="Comparativo de frequência" subtitle="Frequência individual em relação ao mínimo da turma." action={flag} />
      {ordered.length ? <div className="chart" role="img" aria-label={'Frequências da turma, mínimo de ' + shortPct(minimum) + ': ' + ordered.map(r => r.nome + ' ' + pct(r.percentualFrequencia)).join('; ')}>
        <div className="chart-plot" aria-hidden="true"><div className="chart-marker" style={{ left: minimum + '%' }} /></div>
        {ordered.map(r => <div className="chart-row" key={r.id} aria-hidden="true"><span title={r.nome}>{r.nome}</span>
          <div className="chart-track"><i className={statusColor(r.status)} style={{ width: Math.max(0, Math.min(100, r.percentualFrequencia)) + '%' }} /></div>
          <strong>{pct(r.percentualFrequencia)}</strong></div>)}
        <div className="chart-row chart-axis" aria-hidden="true"><span /><div><span>0%</span><span>25%</span><span>50%</span><span>75%</span><span>100%</span></div><span /></div>
      </div> : <Empty title="Nenhum aluno cadastrado" text="Adicione alunos para ver a comparação." />}
    </section>
    <section className="card">
      <PanelHead icon={<Users size={19} />} title="Alunos da turma" subtitle="Clique no nome para abrir a visão individual."
        action={<label className="filter"><span>Status</span><select aria-label="Filtrar por status" value={filter} onChange={e => {
          const value = e.target.value
          if (value === 'Todos' || STATUS.some(status => status === value)) setFilter(value as Status | 'Todos')
        }}><option>Todos</option>{STATUS.map(s => <option key={s}>{s}</option>)}</select></label>} />
      {visible.length ? <div className="table-wrap" role="region" aria-label="Tabela rolável da turma" tabIndex={0}><table><thead><tr><th>Aluno</th><th>Frequência</th><th>Faltas</th><th>Margem</th><th>Status</th><th className="right">Ações</th></tr></thead>
        <tbody>{visible.map(r => <tr key={r.id}><td><button className="student-link" onClick={() => onOpen(r.id)}><span className="avatar" aria-hidden="true">{initials(r.nome)}</span>{r.nome}</button></td>
          <td><strong>{pct(r.percentualFrequencia)}</strong></td><td>{num(r.totalFaltas)}</td><td>{num(r.faltasRestantes)} aulas</td><td><Badge status={r.status} /></td>
          <td><div className="row-actions"><button className="icon-btn" aria-label={'Editar ' + r.nome} onClick={() => onEdit(r)}><Pencil size={16} /></button>
            <button className="icon-btn destructive" aria-label={'Excluir ' + r.nome} onClick={() => onDelete(r)}><Trash2 size={16} /></button></div></td></tr>)}</tbody></table></div>
        : <Empty title="Nenhum aluno neste filtro" text="Altere o filtro ou cadastre um aluno." />}
    </section>
  </>
}
