import { expect, test, type Page } from '@playwright/test'

const uid = '00000000-0000-0000-0000-000000000001'
const pid = '00000000-0000-0000-0000-0000000000a1'
const me = { id: uid, email: 'owner@example.test', full_name: 'Test Owner' }
const base = { project_id: pid }
const tables: Record<string, object[]> = {
  organization_members: [{ org_id: 'o1', user_id: uid, role: 'owner', status: 'active', organizations: { name: 'Example Org' }, profiles: me }],
  projects: [{ id: pid, org_id: 'o1', key: 'WEB', name: 'Website', description: '', scope: '', start_date: null, end_date: null, status: 'active', work_days: [1, 2, 3, 4, 5], day_start: '09:00:00', day_end: '17:00:00', client_sees_defects: false }],
  project_members: [{ ...base, user_id: uid, role: 'tester', skills: [], profiles: me }],
  test_cases: [{ ...base, id: 'c1', key: 'WEB-TC1', title: 'Sign in', priority: 'high', type: 'smoke', est_minutes: 30, status: 'active', version: 1, preconditions: '', required_skill: '' }],
  work_items: [{ ...base, id: 'b1', key: 'WEB-1', type: 'bug', summary: 'Sign in returns an error', status: 'open', priority: 'high', severity: 'major', labels: [], description: '', test_case_id: 'c1', updated_at: '2027-01-01' }],
  executions: [{ ...base, id: 'e1', test_case_id: 'c1', tester_id: uid, result: 'not_run', case_version: 1, build: '', started_at: new Date().toISOString(), completed_at: null }],
  execution_steps: [{ position: 1, action: 'Open the page', expected: 'It loads', result: 'not_run', actual: '' }],
  profiles: [me],
}
const stats = { projects: 1, test_cases: 1, scripts: 1, scheduled: 0, missed: 0, executed_cases: 0, results: { pass: 0, fail: 0, blocked: 0, skipped: 0 }, open_defects: 1, pending_retests: 0, trend: [], defect_trend: [], coverage: [], workload: [] }

async function signedIn(page: Page) {
  const user = { id: uid, aud: 'authenticated', email: me.email }
  await page.addInitScript((session) => localStorage.setItem('sb-supabase-auth-token', session),
    JSON.stringify({ access_token: 'stub', refresh_token: 'stub', token_type: 'bearer', expires_in: 36000, expires_at: Math.floor(Date.now() / 1000) + 36000, user }))
  await page.route('http://supabase.test/**', async (route) => {
    const url = new URL(route.request().url())
    const name = url.pathname.split('/').pop()!
    if (url.pathname.includes('/rpc/')) return route.fulfill({ json: name === 'dashboard_stats' ? stats : 0 })
    const rows = tables[name] ?? []
    const single = route.request().headers()['accept']?.includes('vnd.pgrst.object')
    return route.fulfill({ json: single ? rows[0] : rows })
  })
}

const routes: [string, string][] = [
  ['/', 'Here is where testing stands'], ['/projects', 'Projects'], ['/organization', 'Organization'], ['/profile', 'Profile'], ['/search?q=sign', 'Results for "sign"'],
  [`/p/${pid}`, 'QA Execution Dashboard'], [`/p/${pid}/analytics`, 'Website reports'], [`/p/${pid}/tests`, 'Test repository'], [`/p/${pid}/traceability`, 'Traceability matrix'], [`/p/${pid}/tests/c1`, 'WEB-TC1 · Sign in'], [`/p/${pid}/import`, 'Bulk upload'],
  [`/p/${pid}/schedule`, 'Schedule'], [`/p/${pid}/execute`, 'Run tests'], [`/p/${pid}/execute/e1`, 'WEB-TC1 · Sign in'], [`/p/${pid}/items`, 'QA board'],
  [`/p/${pid}/items/b1`, 'WEB-1 · Sign in returns an error'], [`/p/${pid}/settings`, 'Project settings'], [`/p/${pid}/reports`, 'Billing and monthly calculations'], [`/p/${pid}/activity`, 'Activity and audit log'],
]

for (const [width, device] of [[1280, 'desktop'], [768, 'tablet'], [375, 'mobile']] as const) {
  test(`every screen renders without errors or page overflow (${device})`, async ({ page }) => {
    test.setTimeout(90_000)
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('WebSocket')) errors.push(m.text()) })
    await page.setViewportSize({ width, height: 800 })
    await signedIn(page)
    for (const [path, heading] of routes) {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1, name: heading }), path).toBeVisible()
      await expect(page.getByText('Loading…'), path).toHaveCount(0)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `overflow on ${path}`).toBeLessThanOrEqual(1)
      if (device !== 'tablet' && ['/', `/p/${pid}/items`, `/p/${pid}/settings`].includes(path)) await page.screenshot({ path: `test-results-shots/${device}${path.replace(/\W+/g, '_')}.png` })
    }
    expect(errors).toEqual([])
  })
}

test('create dialog validates and import previews a file', async ({ page }) => {
  await signedIn(page)
  await page.goto(`/p/${pid}/items`)
  await page.getByRole('button', { name: 'Create' }).click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Summary is required')).toBeVisible()
  await page.goto(`/p/${pid}/import`)
  await page.locator('input[type=file]').setInputFiles([{ name: 'cases.csv', mimeType: 'text/csv', buffer: Buffer.from('Test Case,Step,Expected\nNew case,Open,Loads\n,Submit,Done\nNo steps,,\n') }, { name: 'more.csv', mimeType: 'text/csv', buffer: Buffer.from('Test Case,Step,Expected\nSecond file case,Open,Loads\n') }])
  await expect(page.getByText('2 valid · 1 invalid · 0 already exist')).toBeVisible()
  await expect(page.getByText('2 files: cases.csv, more.csv')).toBeVisible()
})

test('command palette, dark mode, and one-key failing opens a prefilled bug', async ({ page }) => {
  await signedIn(page)
  await page.goto(`/p/${pid}/execute/e1`)
  await expect(page.getByText('Step 1 of 1')).toBeVisible()
  await page.keyboard.press('f')
  await expect(page.getByLabel('Summary')).toHaveValue('Sign in: step 1 failed')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Control+k')
  await page.getByLabel('Command search').fill('trace')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Traceability matrix' })).toBeVisible()
  await page.getByRole('button', { name: 'Dark mode' }).click()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await page.goto(`/p/${pid}`)
  await expect(page.getByRole('heading', { name: 'Active Test Run' })).toBeVisible()
  await page.getByRole('button', { name: /^In progress \(1\)/ }).click()
  await expect(page.getByRole('cell', { name: 'Sign in', exact: true })).toBeVisible()
  await page.screenshot({ path: 'test-results-shots/dark.png' })
  await page.getByRole('button', { name: 'Dark mode' }).click()
  await page.screenshot({ path: 'test-results-shots/light.png' })
  await page.goto(`/p/${pid}/tests`)
  await page.getByRole('button', { name: 'New test case' }).click()
  await page.screenshot({ path: 'test-results-shots/drawer.png' })
})

test('signed-out visitors only see the two-step sign-in screen', async ({ page }) => {
  await page.goto(`/p/${pid}/tests`)
  await expect(page.getByRole('heading', { name: 'Sign in to continue' })).toBeVisible()
  await expect(page.getByText('ALT-S Technology Private Limited')).toBeVisible()
  await expect(page.getByAltText('ALT-S')).toBeVisible()
  await page.getByLabel('Email').fill('someone@example.test')
  await page.screenshot({ path: 'test-results-shots/login-1.png' })
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByLabel('Password')).toBeVisible()
  await expect(page.getByText('someone@example.test')).toBeVisible()
  await page.getByRole('button', { name: 'Create an account' }).click()
  await expect(page.getByLabel('Full name')).toBeVisible()
  await page.setViewportSize({ width: 375, height: 760 })
  await page.screenshot({ path: 'test-results-shots/login-mobile.png' })
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
})

// A phone or a laptop: menus must float over the page, dialogs must fit the screen, nothing may scroll sideways.
for (const width of [320, 360, 390, 412, 600, 768, 820, 1024, 1280, 1536]) {
  test(`menus, dialogs and key screens fit at ${width}px`, async ({ page }) => {
    test.setTimeout(90_000)
    await page.setViewportSize({ width, height: width < 700 ? 740 : 860 })
    await signedIn(page)
    await page.goto(`/p/${pid}`)
    await expect(page.getByRole('heading', { level: 1, name: 'QA Execution Dashboard' })).toBeVisible()
    const header = page.locator('header')
    const before = (await header.boundingBox())!.height
    await page.getByRole('button', { name: /^Notifications/ }).click()
    await expect(page.getByText('Notifications', { exact: true })).toBeVisible()
    expect((await header.boundingBox())!.height, 'header grew when notifications opened').toBeLessThanOrEqual(before + 1)
    const panel = (await page.getByText('Mark all read').locator('xpath=ancestor::div[contains(@class,"card")]').boundingBox())!
    expect(panel.x, 'notifications off the left edge').toBeGreaterThanOrEqual(-1)
    expect(panel.x + panel.width, 'notifications off the right edge').toBeLessThanOrEqual(width + 1)
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: /^Notifications/ }).click()
    await page.getByLabel('User menu').click()
    expect((await header.boundingBox())!.height, 'header grew when user menu opened').toBeLessThanOrEqual(before + 1)
    const menu = (await page.getByRole('button', { name: 'Sign out' }).boundingBox())!
    expect(menu.x + menu.width).toBeLessThanOrEqual(width + 1)
    await page.getByLabel('User menu').click()

    for (const path of [`/p/${pid}/tests`, `/p/${pid}/items`, `/p/${pid}/execute/e1`, `/p/${pid}/schedule`, `/p/${pid}/settings`]) {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `sideways scroll on ${path}`).toBeLessThanOrEqual(1)
    }
    await page.goto(`/p/${pid}/tests`)
    await page.getByRole('button', { name: 'New test case' }).click()
    const dialog = (await page.getByRole('dialog').boundingBox())!
    expect(dialog.x).toBeGreaterThanOrEqual(-1)
    expect(dialog.x + dialog.width).toBeLessThanOrEqual(width + 1)
    expect(dialog.y).toBeGreaterThanOrEqual(-1)
    await expect(page.getByRole('button', { name: 'Save' })).toBeVisible()
  })
}

for (const width of [320, 375, 412, 768]) {
  test(`mobile drawer is solid and header stays on one line at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 })
    await signedIn(page)
    await page.goto(`/p/${pid}`)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    const h = (await page.locator('header').boundingBox())!.height
    expect(h, 'header wrapped onto two lines').toBeLessThan(64)
    await page.getByLabel('Open menu').click()
    const aside = page.locator('aside')
    expect(await aside.evaluate((el) => getComputedStyle(el).backdropFilter)).toBe('none')
    const box = (await aside.boundingBox())!
    expect(box.width).toBeLessThanOrEqual(width * 0.9)
    await page.screenshot({ path: `test-results-shots/drawer-${width}.png` })
    await expect(page.getByText('Test Repository')).toBeVisible()
  })
}
