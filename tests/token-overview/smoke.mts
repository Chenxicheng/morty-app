import assert from 'node:assert/strict'
import { app } from 'electron'
import { mkdtemp, mkdir, appendFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const home = await realpath(await mkdtemp(join(tmpdir(), 'overview-smoke-')))
const sessions = join(home, '.aipro', 'sessions')
const log = join(sessions, 'fixture.jsonl')
await mkdir(sessions, { recursive: true })
app.setPath('home', home)
app.setPath('userData', home)
const event = {
  type: 'message.put',
  message: {
    id: '',
    sessionId: 'session',
    role: 'assistant',
    agent: 'agent',
    modelId: '',
    time: { created: Date.now() },
    tokens: { input: 10000, output: 2, reasoning: 1, cache: { read: 5, write: 0 } }
  }
}
const records = Array.from({ length: 11 }, (_, i) =>
  JSON.stringify({ ...event, message: { ...event.message, id: String(i), modelId: 'model-' + i } })
)
await writeFile(log, records.join('\n') + '\n')
const timeout = setTimeout(() => app.exit(1), 20000)
app.once('browser-window-created', (_, window) => {
  window.webContents.once('did-finish-load', async () => {
    const read = (expression: string): Promise<unknown> =>
      window.webContents.executeJavaScript(expression)
    const click = (label: string): Promise<unknown> =>
      read(
        '[...document.querySelectorAll("button")].find(b=>b.textContent.trim()===' +
          JSON.stringify(label) +
          ').click()'
      )
    const total = "document.querySelector('.usage-overview dd')?.textContent"
    async function waitFor(expression: string): Promise<void> {
      for (let i = 0; i < 160; i++) {
        if (await read(expression)) return
        await delay(50)
      }
      throw Error('Timed out waiting for ' + expression)
    }
    let status = 0
    try {
      await click('概览')
      await waitFor(total + "==='110K'")
      await waitFor('document.querySelectorAll("tbody tr").length === 11')
      assert.equal(await read('document.querySelector("select").value'), '5')
      assert.equal(await read('document.querySelectorAll("[data-slot=chart]").length'), 1)
      assert.equal(await read('document.querySelector("dl dd").title'), '110,022')
      const trend = '[aria-label^="用量趋势"]'
      await waitFor(`!!document.querySelector('${trend} .cache-halo')`)
      assert.deepEqual(
        await read(`(() => {
          const chart = document.querySelector('${trend}')
          const body = chart.querySelector('.recharts-bar rect[fill="var(--color-input)"]')
          const output = chart.querySelector('.recharts-bar path[fill="var(--color-output)"]')
          const cache = chart.querySelector('.recharts-line-curve')
          const halo = chart.querySelector('.cache-halo')
          return [!!body?.nextElementSibling, !!output, cache.getAttribute('d') === halo.getAttribute('d'),
            cache.getAttribute('stroke-dasharray') === halo.getAttribute('stroke-dasharray'),
            chart.querySelectorAll('.recharts-line-dots path').length]
        })()`),
        [true, true, true, true, 1]
      )
      for (const dark of [true, false]) {
        const card = dark ? 'rgb(31, 31, 31)' : 'rgb(255, 255, 255)'
        const workspace = dark ? 'rgb(18, 18, 18)' : 'rgb(245, 245, 245)'
        const metric = dark ? 'rgb(148, 210, 183)' : 'rgb(58, 126, 98)'
        assert.deepEqual(
          await read(`(() => {
            document.documentElement.classList.toggle('dark', ${dark})
            const style = selector => getComputedStyle(document.querySelector(selector))
            const icons = [...document.querySelectorAll('dl dt svg, button[aria-label="立即刷新"] svg')]
            return [
              style('main').backgroundColor,
              ...[...document.querySelectorAll('.usage-overview [data-slot="frame-panel"], .usage-overview [data-slot="card"]')].map(el => getComputedStyle(el).backgroundColor),
              style('tbody td:nth-child(3)').color, style('tbody td:nth-child(4)').color,
              style('.recharts-cartesian-axis-tick-value').fill === style('dl dt').color,
              icons.length === 1 && icons.every(el => getComputedStyle(el).color === getComputedStyle(el.closest('dt,button')).color)
            ]
          })()`),
          [workspace, card, card, card, metric, metric, true, true]
        )
      }
      await appendFile(
        log,
        JSON.stringify({
          ...event,
          message: { ...event.message, id: 'next', modelId: 'model-0' }
        }) + '\n'
      )
      await waitFor(total + "==='120K'")
      await click('缓存读取')
      await click('会话')
      await writeFile(log, 'broken')
      await click('概览')
      await waitFor("!!document.querySelector('[role=alert]')")
      assert.equal(await read(total), '120K')
      assert.equal(
        await read(
          "[...document.querySelectorAll('button')].some(b=>['模型','Agent'].includes(b.textContent.trim()))"
        ),
        false
      )
      await writeFile(log, records[0] + '\n')
      await click('重试')
      await waitFor(total + "==='10K'")
      assert.equal(
        await read(
          '[...document.querySelectorAll("button")].find(b=>b.textContent==="缓存读取").getAttribute("aria-pressed")'
        ),
        'false'
      )
      assert.equal(
        await read(
          '[...document.querySelectorAll("thead th")].every(th => getComputedStyle(th).textAlign === "center")'
        ),
        true
      )
      assert.deepEqual(
        await read('[...document.querySelectorAll("thead th")].map(h => h.textContent)'),
        ['模型', '总 Token', '输入', '输出', '用量占比', '有用量的回复']
      )
      assert.deepEqual(
        await read(
          '[...document.querySelectorAll("tbody tr:first-child td")].map(c => c.textContent.trim())'
        ),
        ['model-0', '10K', '10K', '2', '100.0%', '1']
      )
      const refresh = `document.querySelector('button[aria-label="立即刷新"]')`
      const tip = `document.querySelector('[role="tooltip"]')?.textContent`
      const earlier = {
        ...event,
        message: { ...event.message, time: { created: Date.now() - 2 * 86400000 } }
      }
      await writeFile(log, JSON.stringify(earlier) + '\n')
      await read(refresh + '.click()')
      await waitFor(tip + '?.includes("已检查")')
      await click('今天')
      await waitFor('document.querySelector("main").innerText.includes("今天没有用量记录")')
      await click('查看全部记录')
      await waitFor(total + "==='10K'")
      await writeFile(log, '')
      await read(refresh + '.focus()')
      window.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Enter' })
      window.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Enter' })
      await waitFor('document.querySelector("main").innerText.includes("还没有用量记录")')
      await waitFor(tip + '?.includes("已检查")')
      window.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' })
      window.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Escape' })
      await waitFor(`!document.querySelector('[role="tooltip"]')`)
      assert.equal(
        await read('document.querySelector("main").innerText.includes("查看全部记录")'),
        false
      )
      console.log(
        'Electron overview passed: real IPC, 11 rankings, timed refresh, stale snapshot, manual recovery'
      )
    } catch (error) {
      console.error(error)
      status = 1
    } finally {
      clearTimeout(timeout)
      window.destroy()
      await rm(home, { recursive: true, force: true, maxRetries: 3 }).catch(() => {})
      app.exit(status)
    }
  })
})
await import('../../out/main/index.js')
