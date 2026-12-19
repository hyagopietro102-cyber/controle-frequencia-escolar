import test from 'node:test'
import assert from 'node:assert/strict'
import { emptyGrades, readGrades, summarizeGrade, simulateGrade } from '../src/lib/grades'

test('boletim começa sem notas e preserva uma nota zero', () => {
  assert.deepEqual(emptyGrades(), { target: 7, weights: [1, 1, 1], subjects: [] })
  const data = readGrades({ ...emptyGrades(), subjects: [{ id: 'x', name: ' Matemática ', scores: [0, null, 10] }] })
  assert.equal(data.subjects[0].name, 'Matemática')
  assert.deepEqual(summarizeGrade(data.subjects[0].scores, [1, 1, 2]), { count: 2, average: 20 / 3, final: null })
})

test('média final ponderada só existe com três trimestres lançados', () => {
  assert.deepEqual(summarizeGrade([null, null, null], [1, 1, 1]), { count: 0, average: null, final: null })
  assert.deepEqual(summarizeGrade([5, 7, 9], [1, 2, 3]), { count: 3, average: 46 / 6, final: 46 / 6 })
})

test('simulação mantém notas reais, permite nota zero e indica meta inviável', () => {
  const scores: [number, number, null] = [6, 7, null]
  assert.equal(simulateGrade(scores, [null, null, 9], [1, 1, 2], 7).final, 7.75)
  assert.equal(simulateGrade(scores, [null, null, 0], [1, 1, 1], 7).final, 13 / 3)
  assert.equal(simulateGrade([0, 0, null], [null, null, null], [1, 1, 1], 7).possible, false)
  assert.equal(simulateGrade([6, 7, null], [null, null, null], [1, 1, 1], 7).required, 8)
  assert.deepEqual(scores, [6, 7, null])
})

test('validação rejeita notas, pesos, disciplinas duplicadas e estruturas inválidas', () => {
  const d = { id: '1', name: 'Física', scores: [7, 8, null] }
  assert.throws(() => readGrades({ ...emptyGrades(), weights: [0, 1, 1] }), /pesos/)
  assert.throws(() => readGrades({ ...emptyGrades(), subjects: [{ ...d, scores: ['7', 8, 9] }] }), /notas/)
  assert.throws(() => readGrades({ ...emptyGrades(), subjects: [d, { ...d, id: '2', name: 'FISICA' }] }), /repetidas/)
  assert.throws(() => readGrades({ ...emptyGrades(), subjects: [d, { ...d, scores: [11, 8, 9] }] }))
  assert.throws(() => readGrades({ ...emptyGrades(), target: Infinity }))
})
