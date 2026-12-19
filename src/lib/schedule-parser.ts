import { blankMatrix, normalized, SLOTS } from './schedule'

export type PdfWord = { text: string; x: number; y: number; width: number }
export type GradePreview = { turma: string; cells: string[][]; found: number; page?: number }

function weekday(value: string) {
  const word = normalized(value).replace(/[.:-].*/, '').split(' ')[0]
  return ['seg', 'ter', 'qua', 'qui', 'sex'].findIndex(day => word.startsWith(day))
}

function turma(line: string) {
  const clean = normalized(line)
  return clean.match(/\bturma\s*[:#–-]?\s*(\d{2,4}[a-z]?)/i)?.[1]?.toUpperCase()
    ?? clean.match(/\b(\d{2,4})\s*(?:[-–|]\s*)?[123]\s*[ªaºo]?\s*serie\b/)?.[1]
    ?? clean.match(/\b[123]\s*[ªaºo]?\s*serie\s*(?:[-–|]\s*)?(\d{2,4})\b/)?.[1]
    ?? (clean.match(/\b([123])\s*[ªaºo]?\s*serie\b/)?.[1] ? clean.match(/\b([123])\s*[ªaºo]?\s*serie\b/)?.[1] + 'ª Série' : '')
}
const empty = (value: string) => /^[-–—\s]*$/.test(value)
function topLabel(items: readonly string[]) {
  for (const line of items.toReversed()) { const label = turma(line); if (label) return label }
  return ''
}
function count(cells: string[][]) { return cells.flat().filter(Boolean).length }
function cleanup(s: string) { const trimmed = s.trim(); return empty(trimmed) ? '' : trimmed.slice(0, 90) }

export function parseScheduleText(text: string): GradePreview[] {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(x => x.trim() !== '')
  const previews: GradePreview[] = []
  let grid: string[][] | null = null, label = '', row = 0
  for (const line of lines) {
    if (turma(line) && !line.match(/[;|\t]/)) { label = turma(line); grid = null; continue }
    const parts = line.split(/[;|\t]/).map(x => x.trim())
    // Aceita linha com coluna inicial de período, ou cinco disciplinas por linha.
    const values = parts.length === 6 ? parts.slice(1) : parts
    if (values.length !== 5) continue
    if (values.every((v,i) => weekday(v) === i)) {
      grid = blankMatrix(); row = 0
      previews.push({ turma: label, cells: grid, found: 0 })
      continue
    }
    if (!grid) { grid = blankMatrix(); row = 0; previews.push({ turma: label, cells: grid, found: 0 }) }
    if (row < SLOTS) values.forEach((v,i) => { grid![i][row] = cleanup(v) })
    row++
  }
  return previews.map(p => ({ ...p, found: count(p.cells) })).filter(p => p.found)
}

export function parsePdfWords(pages: readonly PdfWord[][]): GradePreview[] {
  const previews: GradePreview[] = []
  for (const [pageIndex, words] of pages.entries()) {
    const grouped: { y: number; items: PdfWord[] }[] = []
    for (const word of words.toSorted((a,b) => b.y - a.y)) {
      if (!word.text.trim()) continue
      const last = grouped[grouped.length - 1]
      if (last && Math.abs(last.y - word.y) <= 3) last.items.push(word)
      else grouped.push({ y: word.y, items: [word] })
    }
    const lines = grouped.map(({items}) => items.sort((a,b) => a.x - b.x))
    const lineText = (line: PdfWord[]) => line.map(w => w.text).join(' ')
    let context: string[] = []
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]
      const headers = WEEKDAYS_MATCH(line)
      if (!headers) { context.push(lineText(line)); continue }
      const cells = blankMatrix()
      const centers = headers.map(w => w.x + w.width / 2)
      const span = (centers[4] - centers[0]) / 4
      if (span < 10) continue
      for (let n = 1, slot = 0; i + n < lines.length && slot < SLOTS; n++) {
        const next = lines[i + n]
        if (WEEKDAYS_MATCH(next) || turma(lineText(next))) break
        if (/^\s*(intervalo|recreio)\s*$/i.test(lineText(next))) continue
        const chunks = Array.from({ length: 5 }, () => [] as string[])
        for (const word of next) {
          if (word.x < headers[0].x - 5 && /^\s*(?:[1-6]\s*[ªºa.]?(?:\s*aula)?|\d{1,2}:\d{2}.*)\s*$/i.test(word.text)) continue
          const center = word.x + word.width / 2
          if (center < centers[0] - span * .57 || center > centers[4] + span * .6) continue
          const col = centers.reduce((best, x, index) => Math.abs(x - center) < Math.abs(centers[best] - center) ? index : best, 0)
          chunks[col].push(word.text)
        }
        if (chunks.flat().length || next.some(w => /^\d\s*[ªºa.]?$/.test(w.text.trim()))) {
          chunks.forEach((tokens, index) => { cells[index][slot] = cleanup(tokens.join(' ')) })
          slot++
        }
      }
      const found = count(cells)
      if (found) previews.push({ turma: topLabel(context), cells, found, page: pageIndex + 1 })
      context = []
    }
  }
  return previews
}
function WEEKDAYS_MATCH(line: PdfWord[]) {
  const headers = Array.from({ length: 5 }, (_, index) => line.find(w => weekday(w.text) === index))
  return headers.every((w): w is PdfWord => !!w) && headers.every((w,i) => i === 0 || w.x > headers[i - 1].x) ? headers : null
}
