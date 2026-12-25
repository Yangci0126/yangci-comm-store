import { expect, test, type Page } from '@playwright/test'

const PASSWORD = 'pipi-bunny-2026'

async function signUp(page: Page, email: string, nickname: string, city: string, avatar: string) {
  await page.goto('/#/register')
  await page.locator('#auth-email').fill(email)
  await page.locator('#auth-password').fill(PASSWORD)
  await page.locator('#auth-confirm').fill(PASSWORD)
  await page.getByRole('button', { name: '领取我的 UID' }).click()
  await expect(page).toHaveURL(/#\/onboarding$/)

  await page.locator('#profile-nickname').fill(nickname)
  await page.getByRole('button', { name: `选择${avatar}头像` }).click()
  await page.getByRole('button', { name: '选择城市' }).click()
  await page.getByLabel('搜索城市或省份').fill(city.replace(/市$/, ''))
  await page.getByRole('option', { name: new RegExp(city) }).first().click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('button', { name: '挂好门牌，进店！' }).click()
  await expect(page).toHaveURL(/#\/app$/)
  await expect(page.locator('.home-hero')).toBeVisible()
}

async function openChat(page: Page, friendName: string, mobile = false) {
  if (mobile) {
    await page.locator('.mobile-nav-item').filter({ hasText: '便利店大厅' }).click()
  } else {
    await page.locator('.side-nav-item').filter({ hasText: '便利店大厅' }).click()
  }
  await page.locator('.friend-row').filter({ hasText: friendName }).click()
  await expect(page.locator('.chat-page')).toBeVisible()
}

async function mobileNav(page: Page, label: string) {
  await page.locator('.mobile-nav-item').filter({ hasText: label }).click()
}

function parseClockToSeconds(text: string): number {
  const hms = text.match(/(\d{2}):(\d{2}):(\d{2})/)
  if (!hms) return 0
  return Number(hms[1]) * 3600 + Number(hms[2]) * 60 + Number(hms[3])
}

test('两户街坊：注册、UID 加好友、慢递在途、送达、丢失与重新寄送', async ({ page: a, context }) => {
  const pageErrors: string[] = []
  const watch = (page: Page) => page.on('pageerror', (error) => pageErrors.push(error.message))
  watch(a)

  // Sign up A. A fresh account must finish onboarding before entering the store.
  await signUp(a, 'yangci@example.com', 'YangCi', '北京市', '柴柴犬')
  await a.goto('/#/app')
  await expect(a.locator('.home-hero')).toBeVisible()
  const uidA = (await a.locator('.home-uid-line .uid-digits').innerText()).replace(/\D/g, '')
  expect(uidA).toMatch(/^[1-9]\d{7}$/)

  // Sign up B in another tab of the same browser (separate sessionStorage, shared demo data).
  const b = await context.newPage()
  watch(b)
  await signUp(b, 'xiaoman@example.com', '小满', '上海市', '糯米兔')
  const uidB = (await b.locator('.home-uid-line .uid-digits').innerText()).replace(/\D/g, '')
  expect(uidB).toMatch(/^[1-9]\d{7}$/)
  expect(uidA).not.toBe(uidB)

  // A searches the exact UID and sends a request.
  await a.locator('.side-nav-item').filter({ hasText: '添加好友' }).click()
  await a.locator('#uid-search-input').fill(uidB)
  await a.getByRole('button', { name: '找一找' }).click()
  await expect(a.locator('.found-card')).toContainText('小满')
  await a.getByRole('button', { name: '加为好友' }).click()
  await expect(a.locator('.relation-badge-waiting')).toContainText('申请已寄出')

  // Before B accepts, A has no friend row yet.
  await a.locator('.side-nav-item').filter({ hasText: '便利店大厅' }).click()
  await expect(a.locator('.friend-row')).toHaveCount(0)

  // B sees the request and accepts. A finds out via its gentle polling without reloading.
  await b.locator('.side-nav-item').filter({ hasText: '添加好友' }).click()
  await expect(b.locator('.requests-box')).toContainText('YangCi')
  await b.locator('.requests-box').getByRole('button', { name: '同意', exact: true }).click()
  await expect(b.getByText('成为好友啦').last()).toBeVisible()
  await a.bringToFront()
  await expect(a.locator('.friend-row').filter({ hasText: '小满' })).toBeVisible({ timeout: 12_000 })

  // Open A's chat and send a car message (Beijing → Shanghai, about 9 h 11 min).
  await a.locator('.friend-row').filter({ hasText: '小满' }).click()
  await expect(a.locator('.chat-empty')).toBeVisible()
  await a.getByRole('radio', { name: '选择汽车' }).click()
  await expect(a.locator('.composer-quote-stats')).toContainText('预计 9 小时 11 分')
  await expect(a.locator('.composer-quote-stats')).toContainText('丢失 1 / 5000 万')
  const carText = '周末一起去看海吗？我这边的风已经先出发了。'
  await a.locator('#composer-textarea').fill(carText)
  await a.locator('.send-button').click()

  const aCard = a.locator('[data-testid="transit-card"]')
  await expect(aCard).toBeVisible()
  await expect(aCard).toContainText('汽车')
  await expect(aCard).toContainText('约 1,104 公里')
  await expect(aCard.locator('[data-testid="countdown"]')).toHaveText(/^\d{2}:\d{2}:\d{2}$/)
  await expect(aCard.locator('.card-message-body')).toHaveText(carText)
  await expect(aCard).toContainText('丢失率 1 / 5000 万')

  // B opens the chat. The envelope + countdown arrive; the body stays sealed.
  await b.bringToFront()
  await openChat(b, 'YangCi')
  const bCard = b.locator('[data-testid="transit-card"]')
  await expect(bCard).toBeVisible()
  await expect(bCard).toContainText('汽车')
  await expect(bCard.locator('.sealed-letter')).toContainText('信的内容封得好好的')
  await expect(b.getByText(carText)).toHaveCount(0)
  const bCountdown = parseClockToSeconds(await bCard.locator('[data-testid="countdown"]').innerText())
  expect(bCountdown).toBeGreaterThan(8 * 3600)
  expect(bCountdown).toBeLessThanOrEqual(10 * 3600)

  // B replies via Internet; it should be delivered in about 3 seconds.
  await b.getByRole('radio', { name: '选择互联网' }).click()
  const fastText = '光速回信：在的！'
  await b.locator('#composer-textarea').fill(fastText)
  await b.locator('.send-button').click()
  await expect(b.locator('[data-testid="transit-card"]').filter({ hasText: '互联网' })).toBeVisible()
  await expect(b.locator('[data-testid="message-body"]').filter({ hasText: fastText })).toBeVisible({
    timeout: 8000,
  })

  // A receives it in real time, unlocks the body, while the car message keeps travelling.
  await a.bringToFront()
  await expect(a.locator('[data-testid="message-body"]').filter({ hasText: fastText })).toBeVisible({
    timeout: 8000,
  })
  await expect(a.locator('[data-testid="transit-card"]').filter({ hasText: '汽车' })).toBeVisible()
  await expect(a.locator('[data-testid="lost-card"]')).toHaveCount(0)
  await expect(a.locator('.message-method-tag').filter({ hasText: '互联网' })).toBeVisible()

  // Arm the local demo's guaranteed loss switch for A's next message.
  await a.locator('.side-nav-item').filter({ hasText: '我的资料' }).click()
  await a.getByRole('button', { name: '让下一封信必定丢失' }).click()
  await expect(a.getByRole('button', { name: '已设置：下一封信必定丢失' })).toBeDisabled()
  await openChat(a, '小满')
  await a.getByRole('radio', { name: '选择互联网' }).click()
  const lostText = '这封可能会走丢，但没关系。'
  await a.locator('#composer-textarea').fill(lostText)
  await a.locator('.send-button').click()

  const aLost = a.locator('[data-testid="lost-card"]')
  await expect(aLost).toBeVisible({ timeout: 8000 })
  await expect(aLost).toContainText('你寄出的信在路上丢失了')
  await expect(aLost.locator('.card-message-lost')).toHaveText(lostText)
  await expect(a.getByRole('button', { name: '放回输入框，重新寄送' })).toBeVisible()

  // B sees the loss, but never receives the lost body.
  await b.bringToFront()
  await expect(b.locator('[data-testid="lost-card"]')).toBeVisible({ timeout: 8000 })
  await expect(b.locator('[data-testid="lost-card"]')).toContainText('一封信在路上丢失了')
  await expect(b.locator('[data-testid="lost-card"]')).toContainText('信的内容没有被打开')
  await expect(b.getByText(lostText)).toHaveCount(0)

  // Resend the lost content. The new attempt is a fresh message and gets delivered.
  await a.bringToFront()
  await a.getByRole('button', { name: '放回输入框，重新寄送' }).click()
  await expect(a.locator('#composer-textarea')).toHaveValue(lostText)
  await a.getByRole('radio', { name: '选择互联网' }).click()
  await a.locator('.send-button').click()
  await expect(a.locator('[data-testid="message-body"]').filter({ hasText: lostText })).toBeVisible({
    timeout: 8000,
  })
  await b.bringToFront()
  await expect(b.locator('[data-testid="message-body"]').filter({ hasText: lostText })).toBeVisible({
    timeout: 8000,
  })

  // Logout and log back in.
  await b.locator('.side-nav-item').filter({ hasText: '我的资料' }).click()
  await b.getByRole('button', { name: '退出登录' }).click()
  await expect(b).toHaveURL(/#\/login$/)
  await b.locator('#auth-email').fill('xiaoman@example.com')
  await b.locator('#auth-password').fill(PASSWORD)
  await b.getByRole('button', { name: '推门进店' }).click()
  await expect(b).toHaveURL(/#\/app$/)
  await expect(b.locator('.friend-row').filter({ hasText: 'YangCi' })).toBeVisible()

  // Removing a friend blocks the chat until they become friends again.
  await b.locator('.friend-row').filter({ hasText: 'YangCi' }).click()
  await b.getByRole('button', { name: '解除好友关系' }).click()
  await expect(b.getByRole('dialog')).toContainText('要解除好友关系吗')
  await b.getByRole('button', { name: '解除好友', exact: true }).click()
  await expect(b).toHaveURL(/#\/app$/)
  await expect(b.locator('.friend-row')).toHaveCount(0)

  expect(pageErrors).toEqual([])
})

test.describe('mobile layout', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('390px 宽度下注册到聊天没有横向溢出', async ({ page: a, context }) => {
    const overflow = async (page: Page, label: string) => {
      const metrics = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }))
      expect(metrics.scrollWidth, `${label} should not overflow horizontally`).toBeLessThanOrEqual(
        metrics.innerWidth + 1,
      )
    }

    await a.goto('/#/register')
    await expect(a.locator('.auth-card')).toBeVisible()
    await overflow(a, 'register')
    await signUp(a, 'mobile-a@example.com', '阿橘', '杭州市', '橘子狐')
    await overflow(a, 'home')
    await a.locator('.mobile-nav-item').filter({ hasText: '添加好友' }).click()
    await expect(a.locator('.uid-search-card')).toBeVisible()
    await overflow(a, 'add-friend')

    const b = await context.newPage()
    await signUp(b, 'mobile-b@example.com', '小莓', '南京市', '焦糖熊')
    const uidB = (await b.locator('.home-uid-line .uid-digits').innerText()).replace(/\D/g, '')
    await b.locator('.mobile-nav-item').filter({ hasText: '添加好友' }).click()
    await a.locator('#uid-search-input').fill(uidB)
    await a.getByRole('button', { name: '找一找' }).click()
    await a.getByRole('button', { name: '加为好友' }).click()
    await b.bringToFront()
    await expect(b.locator('.requests-box')).toBeVisible()
    await overflow(b, 'requests-mobile')
    await b.locator('.requests-box').getByRole('button', { name: '同意', exact: true }).click()
    await mobileNav(b, '便利店大厅')
    await expect(b.locator('.friend-row').filter({ hasText: '阿橘' })).toBeVisible()
    await b.locator('.friend-row').filter({ hasText: '阿橘' }).click()
    await expect(b.locator('.chat-empty')).toBeVisible()
    await overflow(b, 'chat-mobile')
    await b.getByRole('radio', { name: '选择互联网' }).click()
    const message = '在手机上，也要慢慢寄一封信。'
    await b.locator('#composer-textarea').fill(message)
    await b.locator('.send-button').click()
    await expect(b.locator('[data-testid="transit-card"]')).toBeVisible()
    await overflow(b, 'chat-transit-mobile')
    await expect(b.locator('[data-testid="message-body"]').filter({ hasText: message })).toBeVisible({
      timeout: 8000,
    })
    await overflow(b, 'chat-delivered-mobile')
  })
})

test('忘记密码：错误密码有提示，演示模式可重设密码并重新进店', async ({ page }) => {
  await signUp(page, 'reset@example.com', '阿忘', '成都市', '焦糖熊')
  await page.locator('.side-nav-item').filter({ hasText: '我的资料' }).click()
  await page.getByRole('button', { name: '退出登录' }).click()
  await expect(page).toHaveURL(/#\/login$/)

  await page.locator('#auth-email').fill('reset@example.com')
  await page.locator('#auth-password').fill('not-the-right-password')
  await page.getByRole('button', { name: '推门进店' }).click()
  await expect(page.locator('.inline-error')).toContainText('邮箱或密码不对')

  await page.getByRole('link', { name: '把密码忘在店里了？' }).click()
  await expect(page.locator('#forgot-email')).toBeVisible()
  await page.locator('#forgot-email').fill('reset@example.com')
  await page.getByRole('button', { name: '寄出重置邮件' }).click()
  await expect(page.getByRole('heading', { name: '重新设一把钥匙' })).toBeVisible()
  await page.locator('#reset-password').fill('new-key-for-aju-2026')
  await page.locator('#reset-confirm').fill('new-key-for-aju-2026')
  await page.getByRole('button', { name: '设置新密码' }).click()
  await expect(page).toHaveURL(/#\/app$/)
  await expect(page.locator('.home-hero')).toContainText('阿忘')
})
