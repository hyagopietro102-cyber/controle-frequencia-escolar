import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fromCsv, readBook, toCsv } from '../src/lib/backup'
import { makeSeed } from '../src/lib/attendance'

test('round-trip em JSON e CSV com aspas, vírgula, Unicode, quebra de linha e abono', () => {
  const book = makeSeed()
  book.alunos[0].nome = "João, D'Ávila"
  book.alunos[0].totalAulasAno = 1200
  book.faltas[0].detalhe = 'Ciências, "Matemática"\nObservação'
  book.faltas[1].detalhe = ''
  book.faltas[1].abonada = true
  assert.deepEqual(readBook(JSON.parse(JSON.stringify(book))), book)
  assert.deepEqual(fromCsv(toCsv(book)), book)
})
test('prefixa campos que uma planilha poderia interpretar como fórmulas', () => {
  const book = makeSeed()
  book.alunos[0].nome = '+Exemplo'
  book.alunos[1].nome = "'=Literal"
  book.faltas[0].detalhe = '\tExemplo'
  const exported = toCsv(book)
  assert.match(exported, /"\'\+Exemplo"/)
  assert.deepEqual(fromCsv(exported), book)
})
test('rejeita versão desconhecida, data impossível, órfão e duplicidade', () => {
  const book = makeSeed()
  assert.throws(() => readBook({ ...book, versao: 2 }))
  assert.throws(() => readBook({ ...book, alunos: [book.alunos[0], book.alunos[0]] }))
  assert.throws(() => readBook({ ...book, faltas: [{ ...book.faltas[0], data: '2026-02-31' }] }))
  assert.throws(() => readBook({ ...book, faltas: [{ ...book.faltas[0], alunoId: 'órfão' }] }))
})
test('CSV rejeita cabeçalho incorreto, aspas abertas ou abono inválido', () => {
  const csv = toCsv(makeSeed())
  assert.throws(() => fromCsv('aluno,aulas\nHyago,180'))
  assert.throws(() => fromCsv(csv + '"aluno'))
  assert.throws(() => fromCsv(csv.replace(/"0"(?=,"",""\r?\n)/, '"indefinido"')))
})
