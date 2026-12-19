import { validateDailyAttendance, type Absence, type Book, type Rules } from './attendance'
import { readHub } from './hub'
import { SLOTS, type Period } from './schedule'

export const STORAGE_KEY = 'frequencia:book:v1'
export const FILE_LIMIT = 5 * 1024 * 1024
const record = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const integer = (x: unknown, low: number, high: number): x is number =>
  typeof x === 'number' && Number.isSafeInteger(x) && x >= low && x <= high
const str = (x: unknown, max: number, required = true): x is string =>
  typeof x === 'string' && x.length <= max && (!required || x.trim().length > 0) && !x.includes('\u0000')

export function isValidDate(date: unknown): date is string {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false
  const iso = new Date(date + 'T00:00:00.000Z')
  return !Number.isNaN(+iso) && iso.toISOString().slice(0, 10) === date
}

export function readBook(raw: unknown): Book {
  if (!record(raw) || (raw.versao !== 1 && raw.versao !== 2) || !str(raw.turma, 40) || !record(raw.regras)
    || !Array.isArray(raw.alunos) || !Array.isArray(raw.faltas)) {
    throw new Error('Formato de backup inválido ou versão não compatível.')
  }
  const { turma, regras: { totalAulasAno, minimoPercentual, aulasPorDia }, alunos, faltas } = raw
  if (!integer(totalAulasAno, 1, 10000) || !integer(aulasPorDia, 1, 24)
    || typeof minimoPercentual !== 'number' || !Number.isFinite(minimoPercentual)
    || minimoPercentual < 0 || minimoPercentual > 100) throw new Error('Regras da turma inválidas.')
  const rules: Rules = { totalAulasAno, minimoPercentual, aulasPorDia }
  const students = new Set<string>()
  const entries = new Set<string>()
  const result: Book = {
    versao: raw.versao, turma: turma.trim(), regras: rules,
    alunos: alunos.map((x: unknown, i: number) => {
      if (!record(x) || !str(x.id, 100) || students.has(x.id) || !str(x.nome, 100)
        || (x.totalAulasAno !== undefined && !integer(x.totalAulasAno, 1, 10000))) {
        throw new Error('Aluno inválido ou repetido na posição ' + (i + 1) + '.')
      }
      students.add(x.id)
      return { id: x.id, nome: x.nome.trim(), ...(x.totalAulasAno === undefined ? {} : { totalAulasAno: x.totalAulasAno }) }
    }),
    faltas: faltas.map((x: unknown, i: number): Absence => {
      if (!record(x) || !str(x.id, 100) || entries.has(x.id) || !str(x.alunoId, 100)
        || !students.has(x.alunoId) || !isValidDate(x.data) || !integer(x.aulas, 1, 10000)
        || !str(x.detalhe, 250, false) || typeof x.abonada !== 'boolean') {
        throw new Error('Falta inválida, repetida ou sem aluno na posição ' + (i + 1) + '.')
      }
      entries.add(x.id)
      return { id: x.id, alunoId: x.alunoId, data: x.data, aulas: x.aulas, detalhe: x.detalhe, abonada: x.abonada,
        ...(x.periodos === undefined ? {} : { periodos: readPeriods(x.periodos, x.aulas) }) }
    }),
  }
  validateDailyAttendance(result.faltas)
  if (raw.versao === 2) result.hub = readHub(raw.hub, students)
  return result
}

function readPeriods(value: unknown, total: number): Period[] {
  if (!Array.isArray(value) || !value.length || value.length !== total || value.length > SLOTS) throw new Error('A quantidade de aulas não coincide com os horários lançados.')
  const unique = new Set<number>()
  return value.map((x: unknown) => {
    if (!record(x) || !integer(x.numero, 1, SLOTS) || unique.has(x.numero) || !str(x.disciplina, 90, false)) throw new Error('Aula da grade inválida ou repetida.')
    unique.add(x.numero)
    return { numero: x.numero, disciplina: x.disciplina.trim() }
  }).sort((a,b) => a.numero - b.numero)
}

const oldColumns = ['tipo','versao','turma','aluno_id','nome','total_aulas_ano','minimo_percentual','aulas_por_dia','falta_id','data','aulas','disciplina_motivo','abonada']
const dangerous = /^[\s\uFEFF]*[=+\-@\t\r\n]|^[\t\r\n]/
function encodeCell(value: string | number) {
  let s = String(value)
  if (typeof value === 'string' && (dangerous.test(s) || s.startsWith("'"))) s = "'" + s
  return '"' + s.replaceAll('"', '""') + '"'
}
const decodeCell = (s: string) => s.startsWith("'") && (s[1] === "'" || dangerous.test(s.slice(1))) ? s.slice(1) : s

const columns = [...oldColumns, 'periodos_json', 'hub_json']

export function toCsv(book: Book) {
  const { turma, regras: r } = book
  const rows: (string | number)[][] = [
    columns, ['turma',book.versao,turma,'','',r.totalAulasAno,r.minimoPercentual,r.aulasPorDia,'','','','','','',book.hub ? JSON.stringify(book.hub) : ''],
    ...book.alunos.map(a => ['aluno','','',a.id,a.nome,a.totalAulasAno ?? '','','','','','','','','','']),
    ...book.faltas.map(f => ['falta','','',f.alunoId,'','','','',f.id,f.data,f.aulas,f.detalhe,f.abonada ? 1 : 0,
      f.periodos ? JSON.stringify(f.periodos) : '', '']),
  ]
  return '\uFEFF' + rows.map(row => row.map(encodeCell).join(',')).join('\r\n') + '\r\n'
}

function parseCsv(raw: string) {
  const input = raw.replace(/^\uFEFF/, '')
  const header = input.split(/\r?\n/, 1)[0]
  const sep = header.includes(';') && !header.includes(',') ? ';' : ','
  const rows: string[][] = []
  let row: string[] = [], cell = '', state: 'start' | 'plain' | 'quote' | 'after' = 'start'
  const pushCell = () => { row.push(decodeCell(cell)); cell = ''; state = 'start' }
  const pushRow = () => { pushCell(); if (row.some(x => x !== '')) rows.push(row); row = [] }
  for (let i = 0; i < input.length; i++) {
    const c = input[i]
    if (state === 'quote') {
      if (c === '"' && input[i + 1] === '"') { cell += '"'; i++ }
      else if (c === '"') state = 'after'
      else cell += c
    } else if (c === sep) pushCell()
    else if (c === '\r' || c === '\n') {
      if (c === '\r' && input[i + 1] === '\n') i++
      pushRow()
    } else if (state === 'after' || (c === '"' && state !== 'start')) throw new Error('Há aspas inválidas no CSV.')
    else if (c === '"') state = 'quote'
    else { cell += c; state = 'plain' }
  }
  if (state === 'quote') throw new Error('Há uma célula com aspas não fechadas no CSV.')
  pushRow()
  return rows
}

const parseNumeric = (s: string) => s.trim() === '' ? NaN : Number(s.trim().replace(',', '.'))
export function fromCsv(raw: string): Book {
  const [header, ...rows] = parseCsv(raw)
  const expected = header?.length === oldColumns.length ? oldColumns : columns
  if (!header || header.length !== expected.length || !expected.every((c, i) => c === header[i])) {
    throw new Error('Use o cabeçalho do CSV exportado por este aplicativo.')
  }
  if (rows.some(row => row.length !== expected.length)) throw new Error('Há uma linha com número incorreto de colunas.')
  const meta = rows.filter(r => r[0] === 'turma')
  if (meta.length !== 1 || rows.some(r => !['turma','aluno','falta'].includes(r[0]))) {
    throw new Error('CSV sem uma turma válida ou com tipos de linha desconhecidos.')
  }
  const [,versao,turma,,,total,minimo,porDia] = meta[0]
  return readBook({
    versao: parseNumeric(versao), turma, ...(meta[0][14] ? { hub: parsePayload(meta[0][14]) } : {}),
    regras: { totalAulasAno: parseNumeric(total), minimoPercentual: parseNumeric(minimo), aulasPorDia: parseNumeric(porDia) },
    alunos: rows.filter(r => r[0] === 'aluno').map(r => ({
      id: r[3], nome: r[4], totalAulasAno: r[5] === '' ? undefined : parseNumeric(r[5]),
    })),
    faltas: rows.filter(r => r[0] === 'falta').map(r => ({
      alunoId: r[3], id: r[8], data: r[9], aulas: parseNumeric(r[10]), detalhe: r[11],
      abonada: r[12] === '1' ? true : r[12] === '0' ? false : undefined,
      ...(r[13] ? { periodos: parsePayload(r[13]) } : {}),
    })),
  })
}

function parsePayload(text: string): unknown {
  try { return JSON.parse(text) }
  catch { throw new Error('Dados da grade ou do Hub inválidos dentro do CSV.') }
}
