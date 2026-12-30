import { expect, test, type Page } from '@playwright/test'

const box = (page: Page) => page.getByRole('textbox', { name: 'Message', exact: true })
const send = async (page: Page, text: string) => {
  await box(page).fill(text)
  await page.getByRole('button', { name: 'Send', exact: true }).click()
}
const reply = (page: Page) => page.getByRole('article', { name: 'Reply' }).last()
const list = async (page: Page) => {
  const show = page.getByRole('button', { name: 'Show chats' })
  if (await show.isVisible()) await show.click()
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

test('asks, answers and keeps the chat after a reload', async ({ page }) => {
  await send(page, 'Hello there')
  await expect(reply(page)).toContainText('You said: Hello there')
  await expect(reply(page)).toContainText('45 tokens/s')
  await page.reload()
  await expect(reply(page)).toContainText('You said: Hello there')
  await expect((await list(page)).getByRole('button', { name: 'Hello there', exact: true })).toBeVisible()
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
  await box(page).fill('One\nTwo\nThree\nFour')
  const [end, composer] = [await page.getByRole('button', { name: 'Go to the end' }).boundingBox(), await page.locator('.composer').boundingBox()]
  expect(end!.y + end!.height).toBeLessThan(composer!.y)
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
  await expect(reply(page).getByRole('link', { name: 'Deploy your own' })).toBeVisible()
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

test('renames, finds and deletes a chat', async ({ page }) => {
  await send(page, 'Lisbon')
  await expect(reply(page)).toContainText('45 tokens/s')
  const chats = await list(page)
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

test('goes on writing while another chat is open', async ({ page }) => {
  await send(page, 'slow')
  await expect(reply(page)).toContainText('word3')
  await page.getByLabel('New chat').click()
  await expect(page.getByRole('heading', { name: 'Ask what other chats' })).toBeVisible()
  await page.goBack()
  await expect(reply(page)).toContainText('word30')
})

test('remembers the theme', async ({ page }) => {
  await (await list(page)).getByRole('radio', { name: 'Dark' }).click()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
})

test('shows one chat at a time', async ({ page }) => {
  const you = page.getByRole('article', { name: 'You' })
  await send(page, 'Lisbon')
  await expect(reply(page)).toContainText('45 tokens/s')
  await page.getByLabel('New chat').click()
  await expect(you).toHaveCount(0)
  await send(page, 'Porto')
  await expect(reply(page)).toContainText('You said: Porto')
  await expect(you).toHaveCount(1)
  await page.goBack()
  await page.goBack()
  await expect(you).toHaveText(/Lisbon/)
  await expect(you).toHaveCount(1)
})

test('keeps what two tabs write in one chat', async ({ page, context }) => {
  await send(page, 'slow')
  await expect(reply(page)).toContainText('word3')
  const other = await context.newPage()
  await other.goto(page.url())
  await expect(other.getByText('This question has no reply.')).toBeVisible()
  await send(other, 'Porto')
  await expect(reply(other)).toContainText('45 tokens/s')
  await page.getByRole('button', { name: 'Stop' }).click()
  for (const tab of [page, other]) {
    await expect(tab.getByRole('article', { name: 'You' })).toHaveText([/slow/, /Porto/])
    await expect(tab.getByRole('article', { name: 'Reply' })).toHaveText([/word3/, /You said: Porto/])
  }
})

test('keeps a reply that the closing page cut off', async ({ page }) => {
  await send(page, 'slow')
  await expect(reply(page)).toContainText('word5')
  await page.reload()
  await expect(reply(page)).toContainText('word5')
  await expect(reply(page)).toContainText('The page was closed before this reply was done.')
  await expect(reply(page).getByRole('button', { name: 'Write it again' })).toBeVisible()
})

test('offers another try when a reply was stopped before its first word', async ({ page }) => {
  await send(page, 'quiet')
  await page.getByRole('button', { name: 'Stop' }).click()
  await reply(page).getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible()
})

test('shows a reply as plain text when it can’t be drawn', async ({ page }) => {
  await page.route('**/Markdown-*.js', (route) => route.abort())
  await send(page, 'Lisbon')
  await expect(reply(page)).toContainText('You said: Lisbon')
  await expect(box(page)).toBeVisible()
})

test('says when a chat can’t be saved', async ({ page }) => {
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError')
    }
  })
  await send(page, 'Lisbon')
  await expect(reply(page)).toContainText('45 tokens/s')
  await expect(page.locator('main').getByRole('alert')).toContainText('No room left in this browser')
})

test('tells a screen reader about a reply', async ({ page }) => {
  const status = page.getByRole('status')
  await send(page, 'slow')
  await expect(status).toHaveText('Writing a reply')
  await page.getByRole('button', { name: 'Stop' }).click()
  await expect(status).not.toHaveText('Writing a reply')
  await send(page, 'Lisbon')
  await expect(status).toContainText('You said: Lisbon')
})

test('keeps the keyboard in its place', async ({ page, isMobile }) => {
  await send(page, 'Lisbon')
  await expect(reply(page)).toContainText('45 tokens/s')
  const show = page.getByRole('button', { name: 'Show chats' })
  const hide = page.getByRole('button', { name: 'Hide chats' })
  await show.focus()
  await page.keyboard.press('Enter')
  if (isMobile) {
    await expect(page.getByRole('dialog', { name: 'Chats' })).toBeFocused()
    await page.keyboard.press('Escape')
    return expect(show).toBeFocused()
  }
  await expect(hide).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(show).toBeFocused()
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'More for Lisbon' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('menuitem', { name: 'Rename' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('textbox', { name: 'Chat name' })).toBeFocused()
  await page.keyboard.type('Porto')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Porto', exact: true })).toBeFocused()
})

test('fits a low window', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 300 })
  await expect(page.locator('.composer')).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('heading')).toHaveCount(0)
})
