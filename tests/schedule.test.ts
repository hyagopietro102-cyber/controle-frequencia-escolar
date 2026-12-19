import assert from 'node:assert/strict'
import { test } from 'node:test'
import { daySchedule, defaultSchedule, parseSchedule } from '../src/lib/schedule'
import { parsePdfWords, parseScheduleText } from '../src/lib/schedule-parser'
import { makeSeed, studentRows, subjectAbsences, validateDailyAttendance, type Absence } from '../src/lib/attendance'
import { fromCsv, readBook, toCsv } from '../src/lib/backup'
import { defaultHub } from '../src/lib/hub'
import { emptyGrades } from '../src/lib/grades'

const makePeriod = (id: string, number: number, extra: Partial<Absence> = {}): Absence => ({
  id, alunoId:'hyago', data:'2026-02-02', aulas:1, detalhe:'', abonada:false,
  periodos:[{numero:number, disciplina:'Matemática'}], ...extra,
})

test('alterna semanas antes e depois da âncora e respeita exceções', () => {
  const schedule = defaultSchedule()
  schedule.alternar = true
  schedule.A[0][0] = 'Matemática'
  schedule.B[0][0] = 'Português'
  assert.equal(daySchedule(schedule,'2026-02-02').periodos[0].disciplina,'Matemática')
  assert.equal(daySchedule(schedule,'2026-02-09').periodos[0].disciplina,'Português')
  assert.equal(daySchedule(schedule,'2026-01-26').semana,'B')
  assert.equal(daySchedule(schedule,'2026-02-07').fechado,true)
  schedule.excecoes = [{data:'2026-02-09',tipo:'A',motivo:'Troca'}, {data:'2026-02-02',tipo:'Sem aula',motivo:'Feriado'}]
  assert.equal(daySchedule(schedule,'2026-02-09').periodos[0].disciplina,'Matemática')
  assert.equal(daySchedule(schedule,'2026-02-02').fechado,true)
  assert.throws(() => parseSchedule({ ...schedule, inicioSemanaA:'2026-02-03' }))
})
test('organiza texto tabulado, cabeçalho e células vazias', () => {
  const [grid] = parseScheduleText('Turma 205\nAula;Segunda;Terça;Quarta;Quinta;Sexta\n1ª;Matemática;;História;Arte;Biologia\n\tPortuguês\t\tFísica\tArte\tBiologia')
  assert.equal(grid.turma,'205')
  assert.equal(grid.cells[1][0],'')
  assert.equal(grid.cells[2][1],'Física')
  assert.equal(grid.found,8)
})
test('reconstrói colunas PDF por coordenadas e diferencia turmas', () => {
  const row = (y:number, cells:string[]) => cells.map((text,i) => ({text,x:45 + i*100,y,width:36}))
  const heading = ['Segunda','Terça','Quarta','Quinta','Sexta']
  const grids = parsePdfWords([
    [...row(700,['Turma 205']), ...row(660,heading), ...row(620,['Matemática','Arte','Inglês','Física','Biologia']),
      ...row(500,['Turma 206']), ...row(460,heading), ...row(420,['Sociologia','História','Química','Física','Inglês'])]
  ])
  assert.deepEqual(grids.map(x => x.turma),['205','206'])
  assert.equal(grids[1].cells[0][0],'Sociologia')
})
test('impede sobreposição com aula abonada, outra aula ou quantidade manual', () => {
  const first = makePeriod('a',1)
  const second = makePeriod('b',2)
  assert.doesNotThrow(() => validateDailyAttendance([first, second]))
  assert.throws(() => validateDailyAttendance([first, makePeriod('c',1,{abonada:true})]), /já foi lançada/)
  assert.throws(() => validateDailyAttendance([first, {...second,periodos:undefined}]), /dupla contagem/)
  assert.throws(() => validateDailyAttendance([{...second,periodos:undefined},first]), /dupla contagem/)
  const book = makeSeed()
  book.faltas.push(first,{...second,abonada:true})
  assert.equal(studentRows(book)[0].totalFaltas,181)
  assert.deepEqual(subjectAbsences(book.faltas),[{nome:'Matemática',aulas:1}])
})
test('backup do Hub preserva grade, agenda, notas e faltas detalhadas; v1 continua importável', () => {
  const original = makeSeed()
  const hub = defaultHub()
  hub.horario.A[0][0] = 'Matemática'
  hub.agenda.events.push({ id:'prova', titulo:'Prova 1', disciplina:'Matemática', tipo:'Prova', dataHora:'2026-02-02T10:00', status:'Pendente', descricao:'', checklist:[] })
  hub.notas.hyago = emptyGrades()
  const v2 = {...original, versao:2 as const, hub, faltas:[...original.faltas,makePeriod('a',1)]}
  assert.deepEqual(readBook(JSON.parse(JSON.stringify(v2))),v2)
  assert.deepEqual(fromCsv(toCsv(v2)),v2)
  assert.deepEqual(readBook(original),original)
  const oldHeader = '"tipo","versao","turma","aluno_id","nome","total_aulas_ano","minimo_percentual","aulas_por_dia","falta_id","data","aulas","disciplina_motivo","abonada"'
  const oldFilled = 'turma,1,205,,,1250,75,6,,,,,'
  assert.equal(fromCsv(oldHeader+'\n'+oldFilled).versao,1)
  assert.throws(() => readBook({...v2, faltas:[...original.faltas,makePeriod('a',1,{aulas:6})]}))
})
