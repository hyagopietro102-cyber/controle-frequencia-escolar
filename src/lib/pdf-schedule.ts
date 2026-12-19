import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import { parsePdfWords, parseScheduleText, type PdfWord } from './schedule-parser'

export async function readSchedulePdf(file: File) {
  if (file.size > 10 * 1024 * 1024) throw new Error('Use um PDF de até 10 MB.')
  const data = new Uint8Array(await file.arrayBuffer())
  if (new TextDecoder().decode(data.slice(0,5)) !== '%PDF-') throw new Error('O arquivo selecionado não é um PDF válido.')
  GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString()
  const task = getDocument({ data, useSystemFonts: true, disableFontFace: true })
  try {
    const pdf = await task.promise
    if (pdf.numPages > 20) throw new Error('O PDF tem mais de 20 páginas. Separe as páginas que contêm a grade.')
    const pages: PdfWord[][] = []
    let textual = ''
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i)
      const content = await page.getTextContent()
      const words: PdfWord[] = []
      for (const entry of content.items) {
        if (!('str' in entry)) continue
        words.push({ text: entry.str, x: entry.transform[4], y: entry.transform[5], width: entry.width })
        textual += entry.str + (entry.hasEOL ? '\n' : ' ')
      }
      textual += '\n'
      pages.push(words)
      page.cleanup()
    }
    const candidates = parsePdfWords(pages)
    return candidates.length ? candidates : parseScheduleText(textual)
  } finally { await task.destroy() }
}
