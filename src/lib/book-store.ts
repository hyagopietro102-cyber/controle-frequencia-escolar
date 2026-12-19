'use client'

import { makeSeed, type Book, type Theme } from './attendance'
import { STORAGE_KEY, readBook } from './backup'

type Snapshot = { book: Book; theme: Theme; warning: string }
const THEME_KEY = 'frequencia:theme'
const initial: Snapshot = { book: makeSeed(), theme: 'dark', warning: '' }
let saved: Snapshot | undefined
const listeners = new Set<() => void>()

function read(): Snapshot {
  let book = initial.book
  let theme: Theme = 'dark'
  let warning = ''
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const storedTheme = localStorage.getItem(THEME_KEY)
    if (storedTheme === 'light' || storedTheme === 'dark' || storedTheme === 'system') theme = storedTheme
    if (raw !== null) {
      try { book = readBook(JSON.parse(raw)) }
      catch { warning = 'Os dados locais estão ilegíveis. Os exemplos são exibidos; importe um backup para restaurar.' }
    }
  } catch { warning = 'Armazenamento indisponível. Exporte um backup antes de fechar esta página.' }
  return { book, theme, warning }
}

function publish() { for (const callback of listeners) callback() }
function storageChange(event: StorageEvent) {
  if (event.key === STORAGE_KEY || event.key === THEME_KEY || event.key === null) {
    saved = read()
    document.documentElement.dataset.theme = saved.theme
    publish()
  }
}
export function subscribe(callback: () => void) {
  if (!listeners.size) window.addEventListener('storage', storageChange)
  listeners.add(callback)
  return () => {
    listeners.delete(callback)
    if (!listeners.size) window.removeEventListener('storage', storageChange)
  }
}
export function getSnapshot() { return saved ??= read() }
export function getServerSnapshot() { return initial }
export function saveBook(book: Book) {
  const snapshot = getSnapshot()
  let warning = ''
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(book)) }
  catch { warning = 'Não foi possível salvar neste navegador. Exporte um backup antes de sair.' }
  saved = { ...snapshot, book, warning }
  publish()
}
export function setTheme(theme: Theme) {
  const snapshot = getSnapshot()
  let warning = snapshot.warning
  try { localStorage.setItem(THEME_KEY, theme) }
  catch { warning ||= 'O tema não pôde ser salvo para a próxima visita.' }
  document.documentElement.dataset.theme = theme
  saved = { ...snapshot, theme, warning }
  publish()
}
