import assert from 'node:assert/strict'
import { app } from 'electron'
import { mkdtemp, mkdir, appendFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const home = await realpath(await mkdtemp(join(tmpdir(), 'overview-smoke-')))
const sessions = join(home, '.config', 'aipro', 'sessions')
const log = join(sessions, 'fixture.jsonl')
app.setPath('home', home)
app.setPath('userData', home)
const event = {
  type: 'message.put',
  message: {
    id: '',
    sessionId: 'session',
    role: 'assistant',
    finish: 'stop',
    agent: 'agent',
    modelId: '',
    time: { created: Date.now() },
    tokens: { input: 10000, output: 2, reasoning: 1, cache: { read: 5000, write: 0 } }
  }
}
const records = Array.from({ length: 11 }, (_, i) =>
  JSON.stringify({ ...event, message: { ...event.message, id: String(i), modelId: 'model-' + i } })
)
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
      await waitFor(
        "document.querySelector('[role=alert]')?.textContent.includes('~/.config/aipro/sessions')"
      )
      await mkdir(sessions, { recursive: true })
      await writeFile(log, records.join('\n') + '\n')
      await click('重试')
      await waitFor(total + "==='110K'")
      assert.equal(
        await read("document.querySelector('dl button').textContent"),
        '总 Token（按记录）'
      )
      assert.equal(await read("document.querySelectorAll('button[aria-label=立即刷新]').length"), 1)
      const revision = await read('window.usage.refresh().then(r => r.revision)')
      await appendFile(log, '{"type":"other"}\n')
      assert.equal(await read('window.usage.refresh().then(r => r.revision)'), revision)
      await assert.rejects(
        read("window.usage.overview({period:'今天',excludeCache:false,path:'test'})"),
        /Invalid usage request/
      )
      await waitFor('document.querySelectorAll("ul[aria-label=模型排名] li").length === 11')
      assert.equal(
        await read(`(() => {
          const list = document.querySelector('ul[aria-label=模型排名]')
          const panel = list.closest('[data-slot=frame-panel]')
          const frame = panel.closest('[data-slot=frame]')
          const title = frame.querySelector('[data-slot=frame-panel-title]').getBoundingClientRect()
          const sort = frame.querySelector('[aria-label=模型排序]').getBoundingClientRect()
          const card = frame.getBoundingClientRect()
          const surface = panel.getBoundingClientRect()
          const bounds = list.getBoundingClientRect()
          return surface.left === card.left && surface.right === card.right
            && bounds.left === title.left && bounds.right === sort.right
            && [...list.children].every(row =>
              row.firstElementChild.getBoundingClientRect().left === title.left
              && row.lastElementChild.getBoundingClientRect().right === sort.right)
        })()`),
        true
      )
      assert.equal(
        await read(
          "document.querySelector('[aria-labelledby=refresh-interval-label] [data-slot=select-value]').textContent"
        ),
        '5 秒'
      )
      assert.equal(await read('document.querySelectorAll("[data-slot=chart]").length'), 1)
      assert.equal(await read('document.querySelector("dl dd").title'), '110,022')
      assert.equal(
        await read('document.querySelector("dl").innerText.includes("缓存读取占比 50.00%")'),
        true
      )
      const callsCard = "document.querySelector('dl > div:last-child')"
      assert.deepEqual(
        await read('Array.from(' + callsCard + '.children, node => node.textContent)'),
        ['模型调用', '11', '按会话记录 · 0 次失败']
      )
      const trend = '[aria-label^="用量趋势"]'
      await waitFor(
        `!!document.querySelector('${trend} .recharts-bar path[fill="var(--color-input)"]')`
      )
      assert.equal(
        await read(
          `!!document.querySelector('${trend} .recharts-bar path[fill="var(--color-output)"]')`
        ),
        true
      )
      assert.equal(await read(`!!document.querySelector('${trend} .recharts-line')`), false)
      const cacheMenu = "document.querySelector('dl button[aria-haspopup]')"
      window.focus()
      window.webContents.focus()
      await read(cacheMenu + '.focus()')
      await waitFor(cacheMenu + ' === document.activeElement && document.hasFocus()')
      const key = (keyCode: string): void => {
        window.webContents.sendInputEvent({ type: 'keyDown', keyCode })
        window.webContents.sendInputEvent({ type: 'keyUp', keyCode })
      }
      key('Down')
      await waitFor("document.activeElement === document.querySelector('[role=menuitemradio]')")
      assert.equal(
        await read(
          "document.querySelectorAll('[role=menuitemradio]')[1].getAttribute('aria-checked')"
        ),
        'true'
      )
      key('Enter')
      await waitFor(total + "==='55K'")
      assert.equal(await read("document.querySelector('dl dd').title"), '55,022')
      assert.equal(
        await read("document.querySelector('ul[aria-label=模型排名] li strong').textContent"),
        '5,002'
      )
      assert.equal(
        await read("document.querySelector('ul[aria-label=模型排名] li span[title]').title"),
        '5,000'
      )
      assert.equal(
        await read("document.querySelector('dl').innerText.includes('缓存读取占比 50.00%')"),
        true
      )
      assert.equal(
        await read("document.querySelector('main').innerText.includes('输入已扣除缓存读取')"),
        true
      )
      await waitFor(cacheMenu + ' === document.activeElement')
      await read(cacheMenu + '.click()')
      await waitFor("!!document.querySelector('[role=menuitemradio]')")
      await read("document.querySelectorAll('[role=menuitemradio]')[1].click()")
      await waitFor(total + "==='110K'")
      for (const dark of [true, false]) {
        const card = dark ? 'rgb(31, 31, 31)' : 'rgb(255, 255, 255)'
        const workspace = dark ? 'rgb(18, 18, 18)' : 'rgb(245, 245, 245)'
        await read(`document.documentElement.classList.toggle('dark', ${dark})`)
        await waitFor(
          "getComputedStyle(document.querySelector('dl button')).color === getComputedStyle(document.body).color"
        )
        assert.deepEqual(
          await read(`(() => {
            const style = selector => getComputedStyle(document.querySelector(selector))
            const icons = [...document.querySelectorAll('dl dt svg, button[aria-label="立即刷新"] svg')]
            return [
              style('main').backgroundColor,
              ...[...document.querySelectorAll('.usage-overview [data-slot="frame-panel"], .usage-overview [data-slot="card"]')].map(el => getComputedStyle(el).backgroundColor),
              style('.recharts-cartesian-axis-tick-value').fill === style('#refresh-interval-label').color,
              [...document.querySelectorAll('dl, dl *')].every(el => getComputedStyle(el).color === style('body').color),
              icons.length === 2 && icons.every(el => getComputedStyle(el).color === getComputedStyle(el.closest('dt,button')).color)
            ]
          })()`),
          [workspace, card, card, card, true, true, true]
        )
      }
      const failures = [1, 2].map((i) => ({
        ...event,
        message: {
          ...event.message,
          id: 'failed-' + i,
          modelId: 'model-2',
          finish: 'error',
          tokens: { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } }
        }
      }))
      await appendFile(
        log,
        [{ ...event, message: { ...event.message, id: 'next', modelId: 'model-0' } }, ...failures]
          .map((e) => JSON.stringify(e))
          .join('\n') + '\n'
      )
      await waitFor(total + "==='120K'")
      const first = "document.querySelector('ul[aria-label=模型排名] li')"
      assert.equal(await read(first + ".innerText.startsWith('model-0')"), true)
      const tiedModel = "document.querySelectorAll('ul[aria-label=模型排名] li')[1]"
      assert.equal(await read(tiedModel + ".innerText.startsWith('model-2')"), true)
      const modelBeforeSort = await read(tiedModel + '.innerText')
      const sort = "document.querySelector('[aria-label=模型排序]')"
      await read(sort + '.focus()')
      key('Down')
      await waitFor("!!document.querySelector('[role=option]')")
      await read("document.querySelectorAll('[role=option]')[1].click()")
      await waitFor(sort + ".querySelector('[data-slot=select-value]').textContent === '调用次数'")
      await waitFor(first + ".innerText.startsWith('model-2')")
      assert.equal(await read(first + '.innerText'), modelBeforeSort)
      assert.equal(await read(first + ".querySelector('strong').textContent"), '10,002')
      assert.equal(await read(first + ".innerText.includes('3 次调用 · 2 次失败')"), true)
      assert.equal(await read(first + ".innerText.includes('8.3%')"), true)
      const shareWidth = await read(
        first + ".querySelector('[data-slot=progress-indicator]').style.width"
      )
      assert.ok(Math.abs(parseFloat(String(shareWidth)) - 100 / 12) < 0.001)
      await writeFile(log, 'broken')
      await read("document.querySelector('button[aria-label=立即刷新]').click()")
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
        await read(sort + ".querySelector('[data-slot=select-value]').textContent"),
        '调用次数'
      )
      const row = 'document.querySelector("ul[aria-label=模型排名] li")'
      assert.equal(await read(row + ".querySelector('strong').textContent"), '10,002')
      assert.equal(await read(row + ".innerText.includes('1 次调用')"), true)
      const interval = "document.querySelector('[aria-labelledby=refresh-interval-label]')"
      await read(interval + '.focus()')
      key('Down')
      const intervalOptions =
        'document.getElementById(' +
        interval +
        ".getAttribute('aria-controls'))?.querySelectorAll('[role=option]')"
      await waitFor(intervalOptions + '?.length === 8')
      await read(intervalOptions + '[0].click()')
      await waitFor(interval + ".querySelector('[data-slot=select-value]').textContent === '关闭'")
      await waitFor(
        interval +
          " === document.activeElement && !document.querySelector('[data-slot=select-content][data-ending-style]')"
      )
      const refresh = `document.querySelector('button[aria-label="立即刷新"]')`
      const tip = `document.querySelector('[role="tooltip"]')?.textContent`
      const earlier = {
        ...event,
        message: {
          ...event.message,
          finish: 'error',
          tokens: { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } },
          time: { created: Date.now() - 2 * 86400000 }
        }
      }
      await writeFile(log, JSON.stringify(earlier) + '\n')
      await read(refresh + '.click()')
      await waitFor(tip + '?.includes("已检查")')
      await click('今天')
      await waitFor('document.querySelector("main").innerText.includes("今天没有用量记录")')
      await click('查看全部记录')
      await waitFor(total + "==='0'")
      await waitFor(row + "?.innerText.includes('1 次失败')")
      assert.equal(await read(row + ".innerText.includes('无 Token')"), true)
      assert.equal(await read(callsCard + ".querySelector('dd').textContent"), '1')
      assert.equal(await read(callsCard + ".innerText.includes('1 次失败')"), true)
      assert.equal(
        await read('document.querySelector("dl").innerText.includes("缓存读取占比 —")'),
        true
      )
      const excessive = JSON.parse(records[0])
      excessive.message.tokens.cache.read = 12500
      await writeFile(log, JSON.stringify(excessive) + '\n')
      await read(refresh + '.click()')
      await waitFor("document.querySelector('dl').innerText.includes('读取量超过输入')")
      assert.equal(await read("document.querySelector('dl').innerText.includes('125.00%')"), true)
      assert.equal(await read("document.querySelector('dl dd').title"), '10,002')
      await waitFor("!!document.querySelector('.recharts-bar path')")
      window.focus()
      window.webContents.focus()
      await read("document.querySelector('.recharts-surface[tabindex]').focus()")
      await waitFor("document.activeElement.matches('.recharts-surface') && document.hasFocus()")
      key('Right')
      const tooltip = "document.querySelector('.recharts-tooltip-wrapper')?.innerText"
      await waitFor(tooltip + "?.includes('合计')")
      const details = await read(tooltip)
      assert.match(String(details), /10,002/)
      assert.match(String(details), /10,000/)
      assert.match(String(details), /输出\s*2/)
      const lastYear = new Date().getFullYear() - 1
      const previous = JSON.parse(records[1])
      previous.message.time.created = new Date(lastYear, 6, 1, 12).getTime()
      await appendFile(log, JSON.stringify(previous) + '\n')
      await read(refresh + '.click()')
      await waitFor("document.querySelector('dl dd').title === '20,004'")
      assert.equal(
        await read("document.querySelector('main').innerText.includes('每柱最多 7 天')"),
        true
      )
      const years = `Array.from(document.querySelectorAll('.recharts-cartesian-axis-tick-value'),
        tick => tick.textContent.slice(0, 4))`
      await waitFor(years + ".includes('" + lastYear + "')")
      assert.equal(await read(years + ".includes('" + (lastYear + 1) + "')"), true)
      await writeFile(log, '')
      window.focus()
      window.webContents.focus()
      await read(refresh + '.focus()')
      await waitFor(refresh + ' === document.activeElement && document.hasFocus()')
      key('Space')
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
