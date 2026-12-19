import assert from 'node:assert/strict'
import { test } from 'node:test'
import { calculateAttendance, classSummary, DEFAULT_RULES, makeSeed, studentRows } from '../src/lib/attendance'

test('boletim: 180 em 1.250 = 85,60%, com 132 aulas ou 22 dias restantes', () => {
  assert.deepEqual(calculateAttendance(DEFAULT_RULES, 180), {
    totalFaltas: 180, percentualFrequencia: 85.6, limiteMaximoFaltas: 312,
    faltasRestantes: 132, diasRestantes: 22, status: 'Seguro',
  })
})
test('1.200 aulas e casos de fronteira', () => {
  const rules = { ...DEFAULT_RULES, totalAulasAno: 1200 }
  assert.equal(calculateAttendance(rules, 180).percentualFrequencia, 85)
  assert.equal(calculateAttendance(rules, 216).status, 'Seguro')
  assert.equal(calculateAttendance(rules, 217).status, 'Atenção')
  assert.equal(calculateAttendance(rules, 300).status, 'Atenção')
  assert.equal(calculateAttendance(rules, 300).faltasRestantes, 0)
  assert.equal(calculateAttendance(rules, 301).status, 'Risco')
  assert.equal(calculateAttendance(rules, 301).faltasRestantes, -1)
  assert.equal(calculateAttendance(rules, 301).diasRestantes, -1)
})
test('mínimo personalizado, inclusive limite inteiro após aritmética em ponto flutuante', () => {
  const rules = { ...DEFAULT_RULES, totalAulasAno: 1200, minimoPercentual: 80 }
  assert.equal(calculateAttendance(rules, 240).limiteMaximoFaltas, 240)
  assert.equal(calculateAttendance(rules, 240).status, 'Atenção')
  assert.equal(calculateAttendance(rules, 241).status, 'Risco')
  assert.equal(calculateAttendance({ ...rules, minimoPercentual: 90 }, 121).status, 'Risco')
  assert.equal(calculateAttendance({ ...rules, minimoPercentual: 90 }, 120).status, 'Seguro')
})
test('abono e carga anual personalizada afetam só o aluno indicado', () => {
  const book = makeSeed()
  book.alunos[0].totalAulasAno = 1200
  book.faltas.push({ id: 'abono', alunoId: 'hyago', data: '2026-06-29', aulas: 6, abonada: true, detalhe: '' })
  const rows = studentRows(book)
  assert.equal(rows[0].totalFaltas, 180)
  assert.equal(rows[0].percentualFrequencia, 85)
  assert.equal(rows[1].regras.totalAulasAno, 1250)
  assert.equal(rows[1].totalFaltas, 96)
  assert.equal(classSummary(rows)?.risco, 1)
})
test('mediana par/ímpar, média simples, extremos e turma vazia', () => {
  const rows = [90, 95, 95, 70].map(percentualFrequencia => ({ percentualFrequencia, status: 'Seguro' as const }))
  assert.deepEqual(classSummary(rows), { media: 87.5, mediana: 92.5, menor: 70, maior: 95, risco: 0 })
  assert.equal(classSummary(rows.slice(0, 3))?.mediana, 95)
  assert.equal(classSummary([]), null)
})
