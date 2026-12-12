import assert from 'node:assert/strict'
import { app } from 'electron'
import { mkdtemp, mkdir, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const home = await realpath(await mkdtemp(join(tmpdir(), 'sessions-smoke-')))
app.setPath('home', home)
app.setPath('userData', home)
const root = join(home, '.config', 'aipro')
const logs = join(root, 'sessions')
const metadata = join(root, 'storage', 'session', 'demo')
await mkdir(logs, { recursive: true })
await mkdir(metadata, { recursive: true })
const now = Date.now() - 120000
async function add(i: number): Promise<void> {
  const id = 'session-' + i
  const created = now - i * 60000
  const title = i === 21 ? '回归测试 · ' + '长标题'.repeat(30) : '示例会话 ' + i
  await writeFile(
    join(metadata, id + '.json'),
    JSON.stringify({ id, title, directory: '/demo/project-' + (i % 3), time: { created } })
  )
  await writeFile(
    join(logs, id + '.jsonl'),
    JSON.stringify({
      type: 'message.put',
      message: {
        id: 'step',
        sessionId: id,
        role: 'assistant',
        modelId: 'model-' + (i % 2),
        agent: 'main',
        time: { created, completed: created + 5000 },
        tokens: { input: 1000, output: 100, reasoning: 20, cache: { read: 500, write: 0 } },
        finish: 'stop',
        text: 'PRIVATE_MESSAGE'
      }
    })
  )
}
for (let i = 1; i <= 41; i++) await add(i)
const timeout = setTimeout(() => app.exit(1), 20000)
app.once('browser-window-created', (_, window) => {
  window.setSize(1024, 640)
  window.webContents.once('did-finish-load', async () => {
    const read = (expression: string): Promise<unknown> =>
      window.webContents.executeJavaScript(expression)
    async function waitFor(expression: string): Promise<void> {
      for (let i = 0; i < 100; i++) {
        if (await read(expression)) return
        await delay(35)
      }
      throw new Error('Timeout: ' + expression)
    }
    const button = (name: string): string =>
      `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===${JSON.stringify(name)})`
    const click = (name: string): Promise<unknown> => read(button(name) + '.click()')
    const first = "document.querySelector('[aria-label=会话列表] li button')"
    const count = "document.querySelector('[aria-label=会话摘要] dd')?.textContent"
    let status = 0
    try {
      await waitFor("document.querySelector('.usage-overview dd')?.title==='45,100'")
      await click('会话')
      await waitFor(count + "==='41'")
      assert.equal(await read("document.querySelectorAll('[aria-label=会话列表] li').length"), 20)
      assert.equal(
        await read("document.querySelectorAll('[aria-label=会话摘要] dl > div').length"),
        6
      )
      assert.equal(
        await read(
          "document.querySelector('[aria-label=会话摘要] dl > div:nth-child(2) dd').title"
        ),
        '45,100'
      )
      assert.equal(
        await read(
          "document.querySelector('.usage-sessions').scrollWidth<=document.querySelector('.usage-sessions').clientWidth"
        ),
        true
      )
      const scroll = "document.querySelector('.usage-sessions').parentElement"
      await read(scroll + '.scrollTop=540')
      await add(0.5)
      await read("document.querySelector('button[aria-label=立即刷新]').click()")
      await waitFor(count + "==='42'")
      assert.equal(
        await read(first + ".innerText.startsWith('示例会话 1\\n')"),
        true,
        'scrolling down should keep the first batch in place'
      )
      await rm(join(logs, 'session-0.5.jsonl'))
      await read("document.querySelector('button[aria-label=立即刷新]').click()")
      await waitFor(count + "==='41'")
      await click('较早')
      await waitFor(first + "?.innerText.startsWith('回归测试')")
      window.focus()
      window.webContents.focus()
      await read(first + '.focus()')
      await waitFor(first + '===document.activeElement && document.hasFocus()')
      window.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Space' })
      window.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Space' })
      await waitFor("document.querySelector('main').innerText.includes('session-21')")
      await read(scroll + '.scrollTop=420')
      await click('概览')
      await waitFor("!!document.querySelector('.usage-overview dd')")
      await click('会话')
      await waitFor("document.querySelector('main').innerText.includes('session-21')")
      assert.equal(
        await read(scroll + '.scrollTop'),
        420,
        'switching tabs preserves the reading position'
      )
      await rm(join(logs, 'session-5.jsonl'))
      await add(4.5)
      await read("document.querySelector('button[aria-label=立即刷新]').click()")
      await waitFor('!!' + button('查看最新'))
      assert.equal(await read(count), '41')
      await add(10.5)
      await read("document.querySelector('button[aria-label=立即刷新]').click()")
      await waitFor(count + "==='42'")
      assert.equal(
        await read('!!' + button('查看最新')),
        true,
        'a matching session inserted between the first and current page is announced'
      )
      await rm(join(logs, 'session-10.5.jsonl'))
      await add(0)
      await read("document.querySelector('button[aria-label=立即刷新]').click()")
      await waitFor("document.querySelector('[role=tooltip]')?.innerText.includes('已检查')")
      assert.equal(await read(first + ".getAttribute('aria-expanded')"), 'true')
      await waitFor('!!' + button('查看最新'))
      await click('查看最新')
      await waitFor(first + "?.innerText.startsWith('示例会话 0')")
      await click('较早')
      await waitFor(first + "?.innerText.startsWith('示例会话 20')")
      await click('较新')
      await waitFor(first + "?.innerText.startsWith('示例会话 0')")
      await add(-1)
      await read("document.querySelector('button[aria-label=立即刷新]').click()")
      await waitFor(count + "==='43'")
      assert.equal(
        await read(first + ".innerText.startsWith('示例会话 -1')"),
        true,
        'the first page should resume live updates after navigating back'
      )
      const search = "document.querySelector('input[aria-label=搜索会话]')"
      await read(search + '.focus()')
      await waitFor('document.activeElement===' + search)
      window.webContents.insertText('回归测试')
      await waitFor(count + "==='1'")
      assert.equal(await read(first + ".innerText.startsWith('回归测试')"), true)
      await click('概览')
      await waitFor("document.querySelector('.usage-overview dd')?.title==='47,300'")
      await click('会话')
      await waitFor(count + "==='1'")
      await read(search + '.focus()')
      window.webContents.insertText('no-result')
      await waitFor("document.querySelector('main').innerText.includes('没有匹配的会话')")
      await click('清除搜索')
      await waitFor(count + "==='43'")
      await read(button('近 7 天') + '.focus()')
      window.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Space' })
      window.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Space' })
      await waitFor(button('近 7 天') + ".getAttribute('aria-pressed')==='true'")
      assert.equal(
        await read('document.activeElement===' + button('近 7 天')),
        true,
        'the period control must retain keyboard focus'
      )
      await click('概览')
      await waitFor("!!document.querySelector('.usage-overview dd')")
      window.webContents.ipc.handleOnce('usage:sessions', () => {
        throw new Error('Simulated unavailable query')
      })
      await click('会话')
      await waitFor("document.querySelector('[role=alert]')?.innerText.includes('查询失败')")
      await click('重试')
      await waitFor("!document.querySelector('[role=alert]')")
      const options = "{period:'近 30 天',excludeCache:false}"
      const request = 'window.usage.sessions(' + options + ", {search:'',expanded:'session-21'})"
      await writeFile(join(logs, 'session-21.jsonl'), 'broken\n')
      const result = await read(request)
      assert.doesNotMatch(JSON.stringify(result), /PRIVATE_MESSAGE|demo\/project-|session-21/)
      assert.equal(await read(request + '.then(r=>r.sessions)'), 43)
      assert.equal(await read('window.usage.refresh().then(r=>r.issue)'), 'invalid')
      assert.equal(await read('window.usage.overview(' + options + ').then(r=>r.sessions)'), 43)
      await assert.rejects(
        read('window.usage.sessions(' + options + ", {search:'',cursor:{direction:'invalid'}})"),
        /Invalid usage request/
      )
      console.log(
        'Electron sessions passed: navigation, keyboard expansion, stable refresh, paging and search'
      )
    } catch (error) {
      console.error(error)
      status = 1
    } finally {
      clearTimeout(timeout)
      window.destroy()
      await rm(home, { recursive: true, force: true, maxRetries: 3 })
      app.exit(status)
    }
  })
})
await import('../../out/main/index.js')
