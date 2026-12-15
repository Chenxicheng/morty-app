import assert from 'node:assert/strict'
import { appendFile, mkdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { isolateProfile, runSmoke } from '../support/electron.mts'

const profile = isolateProfile()
const { home } = profile
const root = join(home, '.cache', 'aipro')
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
const demo = join(logs, 'session-21.jsonl')
const sessionId = 'session-21'
const part = (id: string, messageId: string, fields: object): object => ({
  type: 'part.put',
  part: { id, messageId, sessionId, ...fields }
})
const prompt = {
  type: 'message.put',
  message: { role: 'user', sessionId, id: 'q', time: { created: now } }
}
const answer = {
  type: 'message.put',
  message: {
    role: 'assistant',
    sessionId,
    id: 'step',
    parentId: 'q',
    modelId: 'model-1',
    time: { created: now - 21 * 60000, completed: now - 21 * 60000 + 5000 },
    tokens: { input: 1000, output: 100, reasoning: 20, cache: { read: 500, write: 0 } },
    finish: 'stop'
  }
}
const snippet = "  SELECT order_id, created_at\n\n  FROM orders WHERE status = 'paid';\n"
const replyText = [
  '**最终答复**',
  '',
  '`inline`',
  '',
  '```sql',
  snippet + '```',
  '',
  '```UnknownLang',
  '  keep <tags>',
  '```',
  '',
  '```',
  '  raw value',
  '```',
  '',
  '~~~xml\r\n  <tag />\r\n~~~',
  '',
  '```',
  '',
  '```',
  '',
  '```ts',
  '  const partial = 1'
].join('\n')
const events = [
  { type: 'session', sessionId },
  prompt,
  part('u', 'q', { type: 'text', text: '**原始提问**' }),
  answer,
  part('think', 'step', {
    type: 'reasoning',
    text: '思考正文不参与查找 review',
    time: { start: 10, end: 1810 }
  }),
  part('s', 'step', {
    type: 'tool',
    callId: 'skill',
    tool: 'Skill',
    state: {
      status: 'completed',
      input: { name: 'review' },
      output: 'x'.repeat(400) + '\nline'.repeat(40) + '\n完整结果'
    }
  }),
  ...['mcp__Docs__search_api', 'mcp__Docs__search_api', 'mcp__Local__search_api'].map((tool, i) =>
    part('mcp-' + i, 'step', {
      type: 'tool',
      callId: 'mcp-' + i,
      tool,
      state: { status: 'completed', input: { query: 'orders' }, output: 'ok' }
    })
  ),
  part('shell', 'step', {
    type: 'tool',
    callId: 'bash',
    tool: 'Bash',
    state: {
      status: 'error',
      input: { command: 'pnpm check', timeout: 1500 },
      error: 'missing file',
      metadata: { exitCode: 1 }
    }
  }),
  part('cancel', 'step', {
    type: 'tool',
    callId: 'cancelled',
    tool: 'Bash',
    state: { status: 'cancelled', input: { command: 'pnpm run demo' } }
  }),
  part('edit', 'step', {
    type: 'tool',
    callId: 'edit',
    tool: 'Edit',
    state: {
      status: 'completed',
      input: { path: 'test.ts' },
      output: 'updated',
      metadata: {
        display: {
          result: {
            path: 'test.ts',
            patch: '--- a/test.ts\n+++ b/test.ts\n@@ -1 +1 @@\n-before\n+after\n'
          }
        }
      }
    }
  }),
  part('rejected', 'step', {
    type: 'tool',
    tool: 'Write',
    callId: 'rejected',
    state: {
      status: 'error',
      input: {},
      error: '未写入',
      metadata: {
        display: {
          result: {
            path: 'demo.ts',
            patch: '--- a/demo.ts\n+++ b/demo.ts\n@@ -1 +1 @@\n-prev\n+next\n'
          }
        }
      }
    }
  }),
  part('task', 'step', {
    type: 'tool',
    callId: 'sub',
    tool: 'Agent',
    state: { status: 'completed', input: {} }
  }),
  { type: 'agent-history.link', fileId: 'current', taskId: 'job' },
  {
    type: 'agent-run.put',
    run: { id: 'job', parentCallId: 'sub', sessionId, status: 'completed', description: '分页审查' }
  },
  part('a', 'step', { type: 'text', text: replyText })
]
const taskEvents = [
  { type: 'session', sessionId, taskId: 'job', fileId: 'current' },
  prompt,
  part('u', 'q', { type: 'text', text: '子任务指令' }),
  {
    ...answer,
    message: {
      ...answer.message,
      modelId: 'child-model',
      tokens: {
        ...answer.message.tokens,
        input: 0,
        output: 0,
        reasoning: 0,
        cache: { read: 0, write: 0 }
      }
    }
  },
  part('r', 'step', { type: 'reasoning', text: '检查分页范围' }),
  part('child-tool', 'step', {
    type: 'tool',
    tool: 'Read',
    callId: 'child-read',
    state: { status: 'completed', input: { path: 'page.ts' }, output: 'child result' }
  }),
  part('a', 'step', { type: 'text', text: '子任务结果' })
]
await writeFile(
  join(logs, 'child.jsonl'),
  taskEvents.map((e) => JSON.stringify(e)).join('\n') + '\n'
)
await writeFile(demo, events.map((e) => JSON.stringify(e)).join('\n') + '\n')
await runSmoke(
  profile,
  async ({ window, read, click, mouseClick, key, insertText, waitFor, button }) => {
    async function refresh(scope = ''): Promise<void> {
      window.focus()
      await waitFor('!document.hidden && document.hasFocus()', 'visible window before refresh')
      await read("document.querySelector('" + scope + "button[aria-label=立即刷新]').click()")
    }
    const first = "document.querySelector('[aria-label=会话列表] li button')"
    const count = "document.querySelector('[aria-label=会话摘要] dd')?.textContent"
    await waitFor("document.querySelector('.usage-overview dd')?.title==='45,100'")
    const detailRequest = "window.usage.detail({id:'session-21',excludeCache:false})"
    assert.equal(await read(detailRequest + '.then(r=>r.detail.turns[0].answer)'), replyText)
    assert.match(
      String(
        await read(
          "window.usage.detail({id:'session-21',path:'bad',excludeCache:false}).catch(e=>e.message)"
        )
      ),
      /Invalid usage request/
    )
    await mouseClick(button('会话'))
    await waitFor(count + "==='41'")
    assert.equal(await read("document.querySelectorAll('[aria-label=会话列表] li').length"), 20)
    assert.equal(
      await read("document.querySelectorAll('[aria-label=会话摘要] dl > div').length"),
      6
    )
    assert.equal(
      await read("document.querySelector('[aria-label=会话摘要] dl > div:nth-child(2) dd').title"),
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
    await refresh()
    await waitFor(count + "==='42'")
    assert.equal(
      await read(first + ".innerText.startsWith('示例会话 1\\n')"),
      true,
      'scrolling down should keep the first batch in place'
    )
    await rm(join(logs, 'session-0.5.jsonl'))
    await refresh()
    await waitFor(count + "==='41'")
    await click('较早')
    await waitFor(first + "?.innerText.startsWith('回归测试')")
    await key('Space', first)
    await waitFor("document.querySelector('main').innerText.includes('session-21')")
    await read(button('会话详情') + ".scrollIntoView({block:'center',behavior:'instant'})")
    const listPosition = await read(scroll + '.scrollTop')
    assert.ok(Number(listPosition) > 0)
    await mouseClick(button('会话详情'))
    await waitFor("document.querySelector('#workspace-title')?.textContent==='会话-session-21'")
    await waitFor("document.querySelector('main strong')?.textContent==='最终答复'")
    assert.equal(
      await read(
        "document.querySelector('[data-align=end]')?.textContent.includes('**原始提问**')"
      ),
      true
    )
    const blocks = "document.querySelectorAll('[aria-label=主会话] [data-slot=code-block]')"
    await waitFor(blocks + '.length===6')
    assert.equal(await read(blocks + "[0].querySelectorAll('code').length"), 1)
    await waitFor(blocks + "[0].querySelectorAll('code span[style]').length>1")
    assert.equal(
      await read(blocks + "[1].querySelector('[data-slot=code-block-title]').textContent"),
      'UnknownLang'
    )
    assert.equal(await read(blocks + "[2].querySelectorAll('code span[style]').length"), 0)
    assert.equal(await read(blocks + "[0].querySelector('code').textContent"), snippet)
    await read(
      "Object.defineProperty(navigator, 'clipboard', {configurable:true,value:{writeText:async value=>{window.copiedCode=value}}});true"
    )
    const copy = blocks + "[0].querySelector('button')"
    assert.equal(await read(copy + '?.textContent'), '复制代码')
    await read(copy + '.click()')
    await waitFor(copy + ".textContent==='已复制'")
    assert.equal(await read('window.copiedCode'), snippet)
    for (const [i, expected] of ['  <tag />\r\n', '\n', '  const partial = 1'].entries()) {
      await read(blocks + '[' + (3 + i) + "].querySelector('button').click()")
      assert.equal(await read('window.copiedCode'), expected)
    }
    await read(
      "Object.defineProperty(navigator, 'clipboard', {configurable:true,value:{writeText:async()=>{throw Error('denied')}}});true"
    )
    await read(blocks + "[1].querySelector('button').click()")
    await waitFor(blocks + "[1].textContent.includes('复制失败')")
    await read('delete navigator.clipboard')
    const steps = "document.querySelector('[data-slot=trace-collapsible-trigger]')"
    await waitFor(steps + "?.innerText.includes('review')")
    assert.match(String(await read(steps + '.textContent')), /mcp__Docs__search_api×2/)
    await mouseClick(steps)
    await waitFor("!!document.querySelector('[data-slot=diff-viewer-line][data-type=add]')")
    await waitFor(
      "document.querySelector('[data-slot=trace-collapsible-content]')?.innerText.includes('mcp__Local__search_api')"
    )
    const thinking = "document.querySelector('button[data-thinking]')"
    assert.equal(await read(thinking + "?.getAttribute('aria-expanded')"), 'false')
    await key('Space', thinking)
    await waitFor("document.querySelector('main').innerText.includes('思考正文不参与查找')")
    const tools = "document.querySelectorAll('main [data-slot=tool-call]')"
    assert.equal(await read(tools + '.length'), 8)
    assert.equal(await read(tools + "[5].innerText.includes('已取消')"), true)
    assert.equal(await read(tools + "[4].innerText.includes('退出码 1')"), true)
    assert.equal(await read(tools + "[4].innerText.includes('pnpm check')"), true)
    assert.equal(await read("document.querySelectorAll('[data-slot=diff-viewer]').length"), 1)
    assert.equal(await read("document.querySelector('main').innerText.includes('未应用')"), true)
    window.setSize(1400, 800)
    await waitFor('window.innerWidth>=1200')
    await waitFor('!!' + button('并排'))
    await click('并排')
    await waitFor("!!document.querySelector('[data-slot=diff-viewer-split-line]')")
    window.setSize(1024, 640)
    await waitFor("!!document.querySelector('[data-slot=diff-viewer-line]')")
    const outputBlock = tools + "[0].querySelector('pre[aria-label=输出]')"
    await read(tools + "[0].scrollIntoView({block:'center'})")
    await waitFor(outputBlock + "?.textContent.endsWith('完整结果')", 'visible output loaded')
    await key('Right', outputBlock)
    await waitFor(outputBlock + '.scrollLeft>0', 'horizontal tool scrolling')
    await key('PageDown', outputBlock, { expectFocus: true })
    await waitFor(outputBlock + '.scrollTop>0', 'vertical tool scrolling')
    const copyOutput = tools + "[0].querySelector('button[title=复制输出]')"
    assert.equal(
      await read(`((block, button) => {
        const bounds = block.getBoundingClientRect()
        const copy = button.getBoundingClientRect()
        return copy.right < bounds.left + block.clientWidth && copy.top >= bounds.top
      })(${outputBlock}, ${copyOutput})`),
      true,
      'copy control stays inside the output viewport to the left of its scrollbar'
    )
    await read(
      "Object.defineProperty(navigator, 'clipboard', {configurable:true,value:{writeText:async value=>{window.copiedCode=value}}});true"
    )
    await mouseClick(copyOutput)
    await waitFor('window.copiedCode===' + outputBlock + '.textContent', 'copy whole tool result')
    await read('delete navigator.clipboard')
    assert.equal(
      await read(
        '((p)=>p.scrollHeight>p.clientHeight && p.scrollWidth>p.clientWidth && p.clientHeight<=244)(' +
          outputBlock +
          ')'
      ),
      true
    )
    assert.equal(
      await read("document.querySelector('main').innerText.includes('展开完整输出')"),
      false
    )
    await key('Space', tools + "[0].querySelector('button')")
    await waitFor(tools + "[0].querySelector('button').getAttribute('aria-expanded')==='false'")
    await key('Space', tools + "[0].querySelector('button')")
    await waitFor(outputBlock + "?.textContent.endsWith('完整结果')", 'reopened tool output')
    const task = "document.querySelector('button[aria-label=分页审查]')"
    assert.equal(await read('!!' + task), true)
    await key('Space', task)
    await waitFor("document.querySelector('[role=dialog]')?.innerText.includes('子任务结果')")
    await key(
      'Space',
      "document.querySelector('[role=dialog] [data-slot=trace-collapsible-trigger]')"
    )
    await waitFor(
      "document.querySelector('[role=dialog] [data-slot=tool-call]')?.innerText.includes('child result')"
    )
    await key('Space', "document.querySelector('[role=dialog] button[data-thinking]')")
    await waitFor("document.querySelector('[role=dialog]').innerText.includes('检查分页范围')")
    const searchInput = "document.querySelector('input[aria-label=查找当前对话]')"
    const drawerFind = "document.querySelector('[role=dialog] button[aria-label=查找]')"
    const shortcut = { modifiers: ['control'] } satisfies Pick<
      Electron.KeyboardInputEvent,
      'modifiers'
    >
    await key('F', drawerFind, shortcut)
    await insertText('子任务结果', searchInput)
    await waitFor("document.querySelector('[role=dialog] [role=status]')?.textContent==='1 / 1'")
    await key('Escape', searchInput, { expectFocus: true })
    await waitFor(
      "!!document.querySelector('[role=dialog]')&&!document.querySelector('input[aria-label=查找当前对话]')"
    )
    await key('Escape', drawerFind, { expectFocus: true })
    await waitFor("!document.querySelector('[role=dialog]') && document.activeElement===" + task)
    await key('F', task, { ...shortcut, expectFocus: true })
    await insertText('review', searchInput)
    await waitFor(
      "document.querySelector('[aria-label=会话详情] [role=status]')?.textContent==='1 / 1'"
    )
    await key('F', searchInput, { ...shortcut, expectFocus: true })
    await insertText('SELECT order_id', searchInput)
    const match = "Array.from(CSS.highlights.get('current-match')??[])[0]?.toString()"
    await waitFor(match + "==='SELECT order_id'")
    await key('F', searchInput, { ...shortcut, expectFocus: true })
    await insertText('created_at FROM orders', searchInput)
    await waitFor(match + "==='created_at\\n\\n  FROM orders'")
    await key('F', searchInput, { ...shortcut, expectFocus: true })
    await insertText('mcp__Docs__search_api', searchInput)
    await waitFor(match + "==='mcp__Docs__search_api'")
    await key('F', searchInput, { ...shortcut, expectFocus: true })
    await insertText('复制代码', searchInput)
    await waitFor(
      "document.querySelector('[aria-label=会话详情] [role=status]')?.textContent==='0 / 0'"
    )
    await key('Escape', searchInput, { expectFocus: true })
    await appendFile(
      demo,
      JSON.stringify(part('a', 'step', { type: 'text', text: '**刷新正文**' })) + '\n'
    )
    await refresh('[aria-label=会话详情] ')
    await waitFor("document.querySelector('main strong')?.textContent==='刷新正文'")
    assert.equal(
      await read("document.querySelector('main').innerText.includes('完整结果')"),
      true,
      'unrelated updates must not close an expanded output'
    )
    const viewport = "document.querySelector('[aria-label=主会话]')"
    await read(
      'new Promise(resolve=>{const el=' +
        viewport +
        ";el.addEventListener('scroll',()=>resolve(true),{once:true});el.scrollTop=30})"
    )
    await waitFor(viewport + '.scrollTop===30')
    await click('概览')
    await waitFor("!!document.querySelector('.usage-overview dd')")
    await click('会话')
    await waitFor("document.querySelector('#workspace-title')?.textContent==='会话-session-21'")
    assert.equal(await read(steps + ".getAttribute('aria-expanded')"), 'true')
    assert.equal(await read(viewport + '.scrollTop'), 30, 'switching menus')
    await appendFile(
      demo,
      JSON.stringify(
        part('a', 'step', { type: 'text', text: '**新增内容**' + '继续阅读。'.repeat(350) })
      ) + '\n'
    )
    await refresh('[aria-label=会话详情] ')
    await waitFor("document.querySelector('main strong')?.textContent==='新增内容'")
    assert.equal(await read(viewport + '.scrollTop'), 30)
    await read(
      "document.querySelector('[aria-label=会话详情] button[aria-label=查看最新]').click()"
    )
    await waitFor(viewport + '.scrollTop>100')
    await mouseClick("document.querySelector('[aria-label=返回会话列表]')")
    await waitFor("document.activeElement?.textContent==='会话详情'")
    assert.equal(await read(scroll + '.scrollTop'), listPosition)
    await click('概览')
    await waitFor("!!document.querySelector('.usage-overview dd')")
    await click('会话')
    await waitFor("document.querySelector('main').innerText.includes('session-21')")
    assert.equal(
      await read(scroll + '.scrollTop'),
      listPosition,
      'switching tabs preserves the reading position'
    )
    await rm(join(logs, 'session-5.jsonl'))
    await add(4.5)
    await refresh()
    await waitFor('!!' + button('查看最新'))
    assert.equal(await read(count), '41')
    await add(10.5)
    await refresh()
    await waitFor(count + "==='42'")
    assert.equal(
      await read('!!' + button('查看最新')),
      true,
      'a matching session inserted between the first and current page is announced'
    )
    await add(0)
    await refresh()
    await waitFor(count + "==='43'", 'newest session added')
    await rm(join(logs, 'session-10.5.jsonl'))
    await refresh()
    await waitFor(count + "==='42'", 'intermediate session removed')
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
    await refresh()
    await waitFor(count + "==='43'")
    assert.equal(
      await read(first + ".innerText.startsWith('示例会话 -1')"),
      true,
      'the first page should resume live updates after navigating back'
    )
    const search = "document.querySelector('input[aria-label=搜索会话]')"
    await read(search + '.focus()')
    await insertText('回归测试', search)
    await waitFor(count + "==='1'")
    assert.equal(await read(first + ".innerText.startsWith('回归测试')"), true)
    await click('概览')
    await waitFor("document.querySelector('.usage-overview dd')?.title==='47,300'")
    await click('会话')
    await waitFor(count + "==='1'")
    await read(search + '.focus()')
    await insertText('no-result', search)
    await waitFor("document.querySelector('main').innerText.includes('没有匹配的会话')")
    await click('清除搜索')
    await waitFor(count + "==='43'")
    await key('Space', button('近 7 天'))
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
    await mouseClick(button('重试'))
    await waitFor(
      "!document.querySelector('[role=alert]') && " +
        first +
        "?.innerText.startsWith('示例会话 -1')",
      'session list recovered'
    )
    await mouseClick(first)
    await waitFor(first + ".getAttribute('aria-expanded')==='true'", 'recovered session expanded')
    const options = "{period:'近 30 天',excludeCache:false}"
    const request = 'window.usage.sessions(' + options + ", {search:'',expanded:'session-21'})"
    const version = detailRequest + '.then(r=>r.detail.revision)'
    const previous = await read(version)
    const output = (revision: unknown): Promise<unknown> =>
      read(
        `window.usage.output({id:'session-21',callId:'skill',revision:${JSON.stringify(revision)}})`
      )
    assert.match(String(await output(previous)), /完整结果/)
    const updated = part('s', 'step', {
      type: 'tool',
      callId: 'skill',
      tool: 'Skill',
      state: { status: 'completed', input: { name: 'review' }, output: '新版输出' }
    })
    await appendFile(demo, JSON.stringify(updated) + '\n')
    assert.equal(await output(previous), null)
    assert.equal(await read('window.usage.refresh().then(r=>r.ok)'), true)
    assert.equal(await output(await read(version)), '新版输出')
    await writeFile(demo, 'broken\n')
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
  },
  (window) => window.setSize(1024, 640)
)
