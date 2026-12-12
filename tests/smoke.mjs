import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { app } from 'electron'

const profile = mkdtempSync(join(tmpdir(), 'morty-smoke-'))
app.setPath('userData', profile)
app.setPath('home', profile)
app.once('quit', () => rmSync(profile, { recursive: true, force: true, maxRetries: 3 }))

const timeout = setTimeout(() => {
  console.error('Electron smoke test timed out')
  app.exit(1)
}, 15000)

app.on('browser-window-created', (_, window) => {
  const errors = []
  window.webContents.on('preload-error', (_, path, error) => errors.push(`${path}: ${error}`))
  window.webContents.on('console-message', (details) => {
    if (details.level === 'error') errors.push(details.message)
  })
  window.webContents.once('did-finish-load', async () => {
    try {
      if (process.env['ELECTRON_RENDERER_URL']) {
        const reload = new Promise((resolve, reject) => {
          window.webContents.once('will-navigate', (event) => {
            if (event.defaultPrevented) reject(new Error('The dev renderer reload was blocked'))
          })
          window.webContents.once('did-finish-load', resolve)
        })
        await Promise.all([
          reload,
          window.webContents.executeJavaScript('setTimeout(() => location.reload(), 0)')
        ])
      }

      const preferences = window.webContents.getLastWebPreferences()
      assert.equal(preferences.sandbox, true)
      assert.equal(preferences.contextIsolation, true)
      assert.equal(preferences.nodeIntegration, false)
      assert.deepEqual(window.getMinimumSize(), [1024, 640])
      const page = await window.webContents.executeJavaScript(`({
        title: document.title,
        require: typeof window.require,
        ipc: typeof window.electron
      })`)
      assert.deepEqual(page, {
        title: 'morty',
        require: 'undefined',
        ipc: 'undefined'
      })
      const layout = await window.webContents.executeJavaScript(`(async () => {
        const nav = document.querySelector('[data-slot="sidebar"][aria-label="主导航"]')
        const main = document.querySelector('[data-slot="sidebar-inset"]')
        const header = document.querySelector('header')
        const heading = header.querySelector('h1')
        const title = heading.querySelector('[data-slot="breadcrumb-page"]')
        const appIcon = header.querySelector('[data-slot="app-mark"]')
        const [overview, sessions] = nav.querySelectorAll('[data-sidebar="menu-button"]')
        const initialHeading = heading.textContent.trim()
        const initialCurrent = overview.getAttribute('aria-current')
        const initialWidth = nav.getBoundingClientRect().width
        overview.focus()
        await new Promise((resolve) => {
          if (document.querySelector('[data-slot="tooltip-content"][data-open]')) return resolve()
          const observer = new MutationObserver(() => {
            if (!document.querySelector('[data-slot="tooltip-content"][data-open]')) return
            observer.disconnect()
            resolve()
          })
          observer.observe(document.body, { subtree: true, childList: true, attributes: true })
        })
        const focused = document.activeElement === overview
        const tooltip = document.querySelector('[data-slot="tooltip-content"][data-open]')?.textContent.trim()
        overview.click()
        await new Promise(requestAnimationFrame)
        const shortcutAllowed = window.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'b', metaKey: true, ctrlKey: true, cancelable: true })
        )
        const overlay = navigator.windowControlsOverlay
        const safeArea = overlay.getTitlebarAreaRect()
        const headingBounds = heading.getBoundingClientRect()
        const iconBounds = appIcon?.getBoundingClientRect()
        const headingCenter = (headingBounds.top + headingBounds.bottom) / 2
        const controlsCenter = (safeArea.top + safeArea.bottom) / 2
        const headerBounds = header.getBoundingClientRect()
        const workspace = main.getBoundingClientRect()
        const workspaceStyle = getComputedStyle(main)
        const rail = nav.getBoundingClientRect()
        const menuButton = overview.getBoundingClientRect()
        const visibleHeaderCenter = (headerBounds.top + workspace.top) / 2
        return {
          initialHeading,
          initialCurrent,
          initialWidth,
          brand: Boolean(nav.querySelector('[aria-label="Morty"]')),
          railBorder: getComputedStyle(nav).borderRightWidth,
          labels: [overview, sessions].map((button) => button.textContent.trim()),
          menuHeight: menuButton.height,
          menuInsets: [menuButton.left - rail.left, rail.right - menuButton.right],
          sessionsHidden: getComputedStyle(sessions.closest('[data-sidebar="menu-item"]')).display === 'none',
          iconWidth: overview.querySelector('svg').getBoundingClientRect().width,
          topBar: headerBounds.bottom <= nav.getBoundingClientRect().top,
          topBarHeight: Math.abs(headerBounds.height - 46) <= 1,
          topBarBorder: getComputedStyle(header).borderBottomWidth,
          appMark: appIcon?.textContent.trim(),
          appMarkBackground: getComputedStyle(appIcon).backgroundColor,
          appIconAligned: Boolean(iconBounds && iconBounds.right <= headingBounds.left &&
            Math.abs((iconBounds.top + iconBounds.bottom) / 2 - headingCenter) <= 1),
          workspaceMeetsTopBar: Math.abs(workspace.top - headerBounds.bottom) <= 1,
          workspaceFillsRow: Math.abs(workspace.left - nav.getBoundingClientRect().right) <= 1 &&
            Math.abs(workspace.right - innerWidth) <= 1 && Math.abs(workspace.bottom - innerHeight) <= 1,
          workspaceCorners: [workspaceStyle.borderTopLeftRadius, workspaceStyle.borderTopRightRadius,
            workspaceStyle.borderBottomRightRadius, workspaceStyle.borderBottomLeftRadius],
          workspaceBorder: workspaceStyle.borderWidth,
          nativeControls: overlay.visible && safeArea.width > 0,
          headingFits: headingBounds.left >= safeArea.left && headingBounds.right <= safeArea.right,
          headingCentered: Math.abs(headingCenter - controlsCenter) <= 1,
          controlsVisuallyCentered: Math.abs(controlsCenter - visibleHeaderCenter) <= 1,
          dragRegion: getComputedStyle(header).getPropertyValue('app-region'),
          breadcrumb: title.textContent,
          titleFontSize: getComputedStyle(title).fontSize,
          focused,
          tooltip,
          shortcutAllowed,
          heading: heading.textContent.trim(),
          current: overview.getAttribute('aria-current'),
          officialActiveStyle: overview.hasAttribute('data-active') && !sessions.hasAttribute('data-active'),
          previousCurrent: sessions.getAttribute('aria-current'),
          width: nav.getBoundingClientRect().width
        }
      })()`)
      assert.deepEqual(layout, {
        initialHeading: '概览',
        initialCurrent: 'page',
        initialWidth: 48,
        brand: false,
        railBorder: '0px',
        labels: ['概览', '会话'],
        menuHeight: 32,
        menuInsets: [8, 8],
        sessionsHidden: false,
        iconWidth: 16,
        topBar: true,
        topBarHeight: true,
        topBarBorder: '0px',
        appMark: 'A',
        appMarkBackground: 'rgba(0, 0, 0, 0)',
        appIconAligned: true,
        workspaceMeetsTopBar: true,
        workspaceFillsRow: true,
        workspaceCorners: ['12px', '0px', '0px', '0px'],
        workspaceBorder: '1px',
        nativeControls: true,
        headingFits: true,
        headingCentered: true,
        controlsVisuallyCentered: true,
        dragRegion: 'drag',
        breadcrumb: '概览',
        titleFontSize: '13px',
        focused: true,
        tooltip: '概览',
        shortcutAllowed: true,
        heading: '概览',
        current: 'page',
        officialActiveStyle: true,
        previousCurrent: null,
        width: 48
      })
      window.setSize(1024, 640)
      window.webContents.setZoomFactor(4)
      const zoomedLayout = await window.webContents.executeJavaScript(`(async () => {
        const narrow = matchMedia('(max-width: 767px)')
        if (!narrow.matches) {
          await new Promise((resolve) => narrow.addEventListener('change', resolve, { once: true }))
        }
        const titlebar = document.querySelector('.window-titlebar').getBoundingClientRect()
        const heading = document.querySelector('h1').getBoundingClientRect()
        const safeArea = navigator.windowControlsOverlay.getTitlebarAreaRect()
        const icon = document.querySelector('[data-sidebar="menu-button"] svg').getBoundingClientRect()
        return {
          railWidth: document.querySelector('[data-slot="sidebar"]').getBoundingClientRect().width,
          iconCentered: icon.left === 16 && icon.width === 16,
          workspaceVisible: document.querySelector('main').clientWidth > 0,
          titlebarFits: titlebar.height === Math.max(safeArea.height, heading.height),
          overflow: document.documentElement.scrollWidth > innerWidth
        }
      })()`)
      window.webContents.setZoomFactor(1)
      assert.deepEqual(zoomedLayout, {
        railWidth: 48,
        iconCentered: true,
        workspaceVisible: true,
        titlebarFits: true,
        overflow: false
      })
      const theme = await window.webContents.executeJavaScript(`(async () => {
        const fonts = await document.fonts.load('16px "Geist Variable"')
        const selected = document.querySelector('[data-slot="sidebar-menu-button"][data-active]')
        const light = getComputedStyle(document.body).backgroundColor
        const selectedLight = getComputedStyle(selected).backgroundColor
        const appMark = document.querySelector('[data-slot="app-mark"]')
        const appMarkLight = getComputedStyle(appMark).color
        document.documentElement.classList.add('dark')
        const dark = getComputedStyle(document.body).backgroundColor
        const selectedDark = getComputedStyle(selected).backgroundColor
        const appMarkDark = getComputedStyle(appMark).color
        document.documentElement.classList.remove('dark')
        return {
          light,
          dark,
          selectedLight,
          selectedDark,
          appMarkChangesWithTheme: appMarkLight !== appMarkDark,
          fontLoaded: fonts.length > 0 && fonts.every(font => font.status === 'loaded')
        }
      })()`)
      assert.deepEqual(theme, {
        light: 'rgb(255, 255, 255)',
        dark: 'rgb(18, 18, 18)',
        selectedLight: 'rgba(0, 0, 0, 0.05)',
        selectedDark: 'rgba(255, 255, 255, 0.1)',
        appMarkChangesWithTheme: true,
        fontLoaded: true
      })
      assert.deepEqual(errors, [])
      console.log(
        'Electron smoke test passed: desktop layout, themes, font, window limits, isolation'
      )
      clearTimeout(timeout)
      app.exit(0)
    } catch (error) {
      console.error(error)
      app.exit(1)
    }
  })
})

await import('../out/main/index.js')
