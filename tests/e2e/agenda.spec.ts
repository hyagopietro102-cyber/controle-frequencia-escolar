import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

test('agenda cria e edita atividade, alerta, checklist, calendário e exclusão', async ({ page }) => {
  await page.addInitScript(() => {
    const messages: string[] = []
    Object.defineProperty(window, '__agendaNotifications', { value: messages })
    class MockNotification {
      static readonly permission = 'granted'
      static requestPermission() { return Promise.resolve('granted') }
      constructor(title: string) { messages.push(title) }
    }
    Object.defineProperty(window, 'Notification', { configurable: true, value: MockNotification })
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Agenda', exact: true }).click()
  await expect(page.getByText('Nenhuma atividade cadastrada')).toBeVisible()
  await page.getByRole('button', { name: 'Nova atividade', exact: true }).click()
  const form = page.getByRole('form', { name: 'Nova atividade' })
  const next = new Date()
  next.setDate(next.getDate() + 1)
  const pad = (n: number) => String(n).padStart(2, '0')
  const due = `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}T14:20`
  await form.getByLabel('Título').fill('Prova de funções')
  await form.getByLabel('Tipo').selectOption('Prova')
  await form.getByLabel('Disciplina').fill('Matemática')
  await form.getByLabel('Data e hora').fill(due)
  await form.getByLabel('Descrição').fill('Equações; funções e gráficos')
  await form.getByRole('button', { name: 'Adicionar item' }).click()
  await form.getByLabel('Texto do item 1').fill('Revisar exercícios')
  await form.getByRole('button', { name: 'Salvar atividade' }).click()

  const banner = page.getByRole('region', { name: 'Alertas de prazo' })
  await expect(banner.getByText('1 prazo próximo')).toBeVisible()
  await expect(banner.getByText('amanhã')).toBeVisible()
  const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Prova de funções' }) })
  await expect(card.getByText(/^Em \d/)).toBeVisible()
  await card.getByText('Checklist de revisão · 0/1').click()
  await card.getByRole('checkbox', { name: 'Revisar exercícios' }).check()
  await expect(card.getByText('Checklist de revisão · 1/1')).toBeVisible()

  await page.getByText('Preferências de alerta', { exact: true }).click()
  const alerts = page.getByRole('form', { name: 'Preferências de alerta' })
  await alerts.getByLabel('Dias de antecedência').fill('7, 3, 1')
  await alerts.getByRole('button', { name: 'Salvar alertas' }).click()
  await expect(alerts.getByRole('status')).toHaveText('Preferências salvas.')
  await alerts.getByRole('button', { name: 'Ativar notificações' }).click()
  await expect.poll(() => page.evaluate(() =>
    (window as Window & { __agendaNotifications?: string[] }).__agendaNotifications?.includes('Agenda escolar: Prova de funções'))
  ).toBe(true)

  const [calendar] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Exportar .ics', exact: true }).click(),
  ])
  expect(calendar.suggestedFilename()).toBe('hub-escolar-agenda.ics')
  const content = await readFile(await calendar.path(), 'utf8')
  expect(content).toContain('BEGIN:VCALENDAR\r\n')
  expect(content).toContain('SUMMARY:Prova de funções\r\n')
  expect(content.replace(/\r?\n[ \t]/g,'')).toContain('[x] Revisar exercícios')

  await page.reload()
  await page.getByRole('button', { name: 'Agenda', exact: true }).click()
  await expect(card.getByText('Checklist de revisão · 1/1')).toBeVisible()
  await page.getByRole('button', { name: 'Editar atividade: Prova de funções' }).click()
  const edit = page.getByRole('form', { name: 'Editar atividade' })
  await edit.getByLabel('Status').selectOption('Concluído')
  await edit.getByRole('button', { name: 'Salvar atividade' }).click()
  await expect(card.getByText('Atividade concluída')).toBeVisible()
  await expect(banner).toHaveCount(0)
  await page.getByRole('button', { name: 'Excluir atividade: Prova de funções' }).click()
  await page.getByRole('button', { name: 'Confirmar exclusão' }).click()
  await expect(page.getByText('Nenhuma atividade cadastrada')).toBeVisible()
})

test('pré-confirma ICS externo e evita importação duplicada', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name:'Agenda',exact:true }).click()
  const importButton = page.getByRole('button',{name:'Importar .ics',exact:true})
  const ics = Buffer.from(['BEGIN:VCALENDAR','VERSION:2.0','BEGIN:VEVENT','UID:external-1',
    'DTSTART:20261221T100000','SUMMARY:Atividade do calendário externo','END:VEVENT','END:VCALENDAR'].join('\r\n'))
  for (const run of [1,2]) {
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'),importButton.click()])
    await chooser.setFiles({name:'agenda.ics',mimeType:'text/calendar',buffer:ics})
    if (run === 1) {
      await expect(page.getByText('1 novas atividades', { exact:false })).toBeVisible()
      await expect(page.getByRole('heading',{name:'Atividade do calendário externo'})).toHaveCount(0)
      await page.getByRole('button',{name:'Adicionar à agenda'}).click()
    } else await expect(page.getByText('Nenhum evento novo',{exact:false})).toBeVisible()
    await expect(page.getByRole('heading',{name:'Atividade do calendário externo'})).toHaveCount(1)
  }
})
