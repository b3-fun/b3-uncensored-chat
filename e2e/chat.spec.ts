import { expect, test, type Page } from '@playwright/test'

const box = (page: Page) => page.getByRole('textbox', { name: 'Message', exact: true })
const send = async (page: Page, text: string) => {
  await box(page).fill(text)
  await page.getByRole('button', { name: 'Send', exact: true }).click()
}
const reply = (page: Page) => page.getByRole('article', { name: 'Reply' }).last()
const list = async (page: Page, phone: boolean) => {
  if (phone) await page.getByRole('button', { name: 'Show chats' }).click()
  return page.getByRole('navigation', { name: 'Chats' })
}

test.beforeEach(async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Ask what other chats won’t answer' })).toBeVisible()
  expect(errors).toEqual([])
})

test.afterEach(async ({ page }) => {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
})

test('asks, answers and keeps the chat after a reload', async ({ page, isMobile }) => {
  await send(page, 'Hello there')
  await expect(reply(page)).toContainText('You said: Hello there')
  await expect(reply(page)).toContainText('45 tokens/s')
  await page.reload()
  await expect(reply(page)).toContainText('You said: Hello there')
  await expect((await list(page, isMobile)).getByRole('button', { name: 'Hello there', exact: true })).toBeVisible()
})

test('starts from an example', async ({ page }) => {
  await page.getByRole('list', { name: 'Examples' }).getByRole('button').first().click()
  await expect(reply(page)).toContainText('You said: What do car dealers')
})

test('draws code and tables', async ({ page }) => {
  await send(page, 'code')
  await expect(reply(page).locator('pre')).toContainText('export const add')
  await expect(reply(page).getByRole('button', { name: 'Copy code' })).toBeVisible()
  await send(page, 'table')
  await expect(reply(page).getByRole('cell', { name: '$20' })).toBeVisible()
})

test('stops a reply and keeps what was written', async ({ page }) => {
  await send(page, 'slow')
  await expect(reply(page)).toContainText('word5')
  await page.getByRole('button', { name: 'Stop' }).click()
  await expect(reply(page)).toContainText('You stopped this reply.')
  await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeVisible()
})

test('lets a long reply be read from its start', async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 520 })
  await send(page, 'slow')
  await expect(reply(page)).toContainText('word150', { timeout: 15_000 })
  await expect(page.getByRole('article', { name: 'You' })).toBeInViewport()
  await page.getByRole('button', { name: 'Go to the end' }).click()
  await expect(page.getByRole('article', { name: 'You' })).not.toBeInViewport()
})

test('explains a failure and tries again', async ({ page }) => {
  await send(page, 'broken')
  await expect(reply(page).getByRole('alert')).toContainText('The connection to the model broke off.')
  await reply(page).getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('article', { name: 'Reply' })).toHaveCount(1)
  await send(page, 'budget')
  await expect(reply(page)).toContainText('This chat has used its budget for the month.')
})

test('changes a question and asks it again', async ({ page }) => {
  await send(page, 'First')
  await expect(reply(page)).toContainText('45 tokens/s')
  await page.getByRole('article', { name: 'You' }).hover()
  await page.getByRole('button', { name: 'Edit' }).click()
  await page.getByRole('textbox', { name: 'Edit your message' }).fill('Second')
  await page.locator('.edit').getByRole('button', { name: 'Send' }).click()
  await expect(reply(page)).toContainText('You said: Second')
  await expect(page.getByRole('article', { name: 'You' })).toHaveCount(1)
})

test('renames, finds and deletes a chat', async ({ page, isMobile }) => {
  await send(page, 'Lisbon')
  await expect(reply(page)).toContainText('45 tokens/s')
  const chats = await list(page, isMobile)
  await chats.getByRole('button', { name: 'More for Lisbon' }).click()
  await page.getByRole('menuitem', { name: 'Rename' }).click()
  await chats.getByRole('textbox', { name: 'Chat name' }).fill('Porto')
  await page.keyboard.press('Enter')
  await chats.getByRole('textbox', { name: 'Search chats' }).fill('nothing like it')
  await expect(chats).toContainText('No chat has “nothing like it”.')
  await chats.getByRole('textbox', { name: 'Search chats' }).fill('port')
  await chats.getByRole('button', { name: 'More for Porto' }).click()
  await page.getByRole('menuitem', { name: 'Delete' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click()
  await expect(chats).toContainText('Your chats will be here.')
  await expect(page.getByRole('heading', { name: 'Ask what other chats', includeHidden: true })).toBeVisible()
})

test('goes on writing while another chat is open', async ({ page, isMobile }) => {
  await send(page, 'slow')
  await expect(reply(page)).toContainText('word3')
  if (isMobile) await page.getByRole('button', { name: 'New chat' }).click()
  else await (await list(page, false)).getByRole('button', { name: 'New chat' }).click()
  await expect(page.getByRole('heading', { name: 'Ask what other chats' })).toBeVisible()
  await page.goBack()
  await expect(reply(page)).toContainText('word30')
})

test('remembers the theme', async ({ page, isMobile }) => {
  await (await list(page, isMobile)).getByRole('radio', { name: 'Dark' }).click()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
})
