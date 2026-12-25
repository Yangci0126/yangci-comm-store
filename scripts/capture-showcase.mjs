// Captures the documentation screenshots from the local demo build.
// Usage: pnpm build:demo && node scripts/capture-showcase.mjs
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

const BASE = process.env.SMOKE_BASE ?? 'http://127.0.0.1:4173'
const OUT = resolve('docs/screenshots')
mkdirSync(OUT, { recursive: true })
const CHROME =
  process.env.CHROME_PATH ?? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'

const browser = await chromium.launch({ executablePath: CHROME, headless: true })

async function quiet(page) {
  await page.addStyleTag({ content: '.toast-stack{display:none!important}' })
  await page.mouse.move(1, 1)
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(320)
}

async function shot(page, name, fullPage = false) {
  await quiet(page)
  await page.screenshot({ path: resolve(OUT, name), fullPage })
  console.log('saved', name)
}

async function mobileNav(page, label) {
  await page.locator('.mobile-nav-item').filter({ hasText: label }).click()
}

function makeSignUp(mobile = false) {
  return async (page, email, nickname, city, avatar) => {
    await page.goto(`${BASE}/#/register`, { waitUntil: 'networkidle' })
    await page.locator('#auth-email').fill(email)
    await page.locator('#auth-password').fill('pipi-bunny-2026')
    await page.locator('#auth-confirm').fill('pipi-bunny-2026')
    await page.getByRole('button', { name: '领取我的 UID' }).click()
    await page.waitForURL(/#\/onboarding/, { timeout: 8000 })
    await page.locator('#profile-nickname').fill(nickname)
    await page.getByRole('button', { name: `选择${avatar}头像` }).click()
    await page.getByRole('button', { name: '选择城市' }).click()
    await page.getByLabel('搜索城市或省份').fill(city.replace(/市$/, ''))
    await page.getByRole('option', { name: new RegExp(city) }).first().click()
    await page.getByRole('button', { name: '挂好门牌，进店！' }).click()
    await page.waitForURL(/#\/app$/, { timeout: 8000 })
    await page.locator('.home-hero').waitFor()
    if (mobile) void mobileNav
  }
}

try {
  // Desktop showcase flow
  const desk = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai',
  })
  const a = await desk.newPage()
  const signUpDesk = makeSignUp(false)
  await a.goto(`${BASE}/#/login`, { waitUntil: 'networkidle' })
  await shot(a, 'login-desktop.png')
  await signUpDesk(a, 'yangci@example.com', 'YangCi', '北京市', '柴柴犬')

  // Profile page (also useful to check the populated form after onboarding).
  await a.locator('.side-nav-item').filter({ hasText: '我的资料' }).click()
  await a.locator('.profile-card').waitFor()
  await shot(a, 'profile.png', true)

  const b = await desk.newPage()
  await signUpDesk(b, 'xiaoman@example.com', '小满', '上海市', '糯米兔')
  const uidB = (await b.locator('.home-uid-line .uid-digits').innerText()).replace(/\D/g, '')

  await a.locator('.side-nav-item').filter({ hasText: '添加好友' }).click()
  await a.locator('#uid-search-input').fill(uidB)
  await a.getByRole('button', { name: '找一找' }).click()
  await a.locator('.found-card').waitFor()
  await shot(a, 'add-friend.png', true)
  await a.getByRole('button', { name: '加为好友' }).click()
  await a.locator('.relation-badge-waiting').waitFor()
  await b.locator('.side-nav-item').filter({ hasText: '添加好友' }).click()
  await b.locator('.requests-box').waitFor()
  await b.locator('.requests-box').getByRole('button', { name: '同意', exact: true }).click()
  await b.locator('.side-nav-item').filter({ hasText: '便利店大厅' }).click()
  await b.locator('.friend-row').waitFor()
  await a.locator('.side-nav-item').filter({ hasText: '便利店大厅' }).click()
  await a.locator('.friend-row').waitFor({ timeout: 12000 })
  await shot(a, 'home.png', true)

  await a.locator('.friend-row').click()
  await a.locator('.chat-empty').waitFor()
  await a.getByRole('radio', { name: '选择汽车' }).click()
  await a.locator('#composer-textarea').fill('周末一起去看海吗？我这边的风已经先出发了。')
  await a.locator('.send-button').click()
  await a.locator('.delivery-card-transit').waitFor()
  await a.waitForTimeout(400)
  await shot(a, 'chat-transit.png')

  await b.locator('.friend-row').click()
  await b.locator('.delivery-card-transit').waitFor({ timeout: 8000 })
  await shot(b, 'chat-sealed.png')

  // A lost message, from the sender's point of view.
  await a.locator('.side-nav-item').filter({ hasText: '我的资料' }).click()
  await a.getByRole('button', { name: '让下一封信必定丢失' }).click()
  await a.locator('.side-nav-item').filter({ hasText: '便利店大厅' }).click()
  await a.locator('.friend-row').click()
  await a.getByRole('radio', { name: '选择互联网' }).click()
  await a.locator('#composer-textarea').fill('这封可能会走丢，但没关系。')
  await a.locator('.send-button').click()
  await a.locator('[data-testid="lost-card"]').waitFor({ timeout: 8000 })
  await a.waitForTimeout(300)
  await shot(a, 'chat-lost.png')
  await desk.close()

  // Mobile showcase flow
  const mobileContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai',
  })
  const m = await mobileContext.newPage()
  const signUpMobile = makeSignUp(true)
  await m.goto(`${BASE}/#/login`, { waitUntil: 'networkidle' })
  await signUpMobile(m, 'm-aju@example.com', '阿橘', '杭州市', '橘子狐')
  const mb = await mobileContext.newPage()
  await signUpMobile(mb, 'm-xiaomei@example.com', '小莓', '南京市', '焦糖熊')
  const muid = (await mb.locator('.home-uid-line .uid-digits').innerText()).replace(/\D/g, '')
  await mobileNav(mb, '添加好友')
  await mobileNav(m, '添加好友')
  await m.locator('#uid-search-input').fill(muid)
  await m.getByRole('button', { name: '找一找' }).click()
  await m.getByRole('button', { name: '加为好友' }).click()
  await mb.locator('.requests-box').waitFor()
  await mb.locator('.requests-box').getByRole('button', { name: '同意', exact: true }).click()
  await mobileNav(mb, '便利店大厅')
  await mobileNav(m, '便利店大厅')
  await m.locator('.friend-row').waitFor({ timeout: 12000 })
  await m.locator('.friend-row').click()
  await m.locator('.chat-empty').waitFor()
  await m.getByRole('radio', { name: '选择互联网' }).click()
  await m.locator('#composer-textarea').fill('在手机上，也要慢慢寄一封信。')
  await m.locator('.send-button').click()
  await m.locator('.delivery-card-transit').waitFor()
  await shot(m, 'mobile-chat.png')
  await mobileContext.close()
  console.log('showcase captured')
} catch (error) {
  console.error('SHOWCASE FAILED', error)
  process.exitCode = 1
} finally {
  await browser.close()
}
