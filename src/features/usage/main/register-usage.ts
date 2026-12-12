import { app, ipcMain, type IpcMainInvokeEvent } from 'electron'
import { join } from 'node:path'
import { z } from 'zod'
import { createAiproProvider, InvalidUsage, type Snapshot } from '../../../providers/aipro/provider'
import { InvalidUsagePath, MissingSessions } from '../../../providers/aipro/files'
import { makeReport } from '../../token-overview/main/report'
import { sessionsReport } from '../../sessions/main/report'
import { channels, type RefreshResult } from '../shared/api'
import { periods, type Filters } from '../shared/usage'
import { localDay, selectUsage, type Scope } from './scope'

const filters = z.strictObject({ period: z.enum(periods), excludeCache: z.boolean() })
const sessionQuery = z.strictObject({
  search: z.string().max(256),
  cursor: z
    .strictObject({
      direction: z.enum(['newer', 'older', 'stay']),
      since: z.number().int().nonnegative().optional(),
      key: z.strictObject({ created: z.number().int().nonnegative(), id: z.string() })
    })
    .optional(),
  expanded: z.string().optional()
})

export function registerUsage(isTrustedSender: (event: IpcMainInvokeEvent) => boolean): void {
  const root = join(app.getPath('home'), '.config', 'aipro')
  const load = createAiproProvider(join(root, 'sessions'), join(root, 'storage', 'session'))
  let snapshot: Snapshot | undefined
  let today = ''
  let lastDiagnostic = ''
  function scope({ period, excludeCache }: Filters): Scope {
    if (!snapshot) throw new Error('No usage data')
    return selectUsage(snapshot.sessions, today, period, excludeCache)
  }

  function handle<T extends unknown[]>(
    channel: string,
    schema: z.ZodType<T>,
    run: (...args: T) => unknown
  ): void {
    ipcMain.handle(channel, (event, ...args: unknown[]) => {
      if (!isTrustedSender(event)) throw new Error('Invalid usage request')
      const input = schema.safeParse(args)
      if (!input.success) throw new Error('Invalid usage request')
      return run(...input.data)
    })
  }

  handle(channels.overview, z.tuple([filters]), (options) => makeReport(scope(options)))
  handle(channels.sessions, z.tuple([filters, sessionQuery]), (options, query) =>
    sessionsReport(scope(options), query, snapshot?.metadataIssues, snapshot?.revision)
  )
  handle(channels.refresh, z.tuple([]), async (): Promise<RefreshResult> => {
    try {
      snapshot = await load()
      today = localDay(Date.now())
      lastDiagnostic = ''
      return { ok: true, revision: snapshot.revision, today }
    } catch (error) {
      const issue =
        error instanceof MissingSessions
          ? 'missing'
          : error instanceof InvalidUsage
            ? 'invalid'
            : 'read'
      const detail =
        error instanceof InvalidUsage || error instanceof InvalidUsagePath
          ? error.message
          : error instanceof Error && 'syscall' in error && 'code' in error
            ? String(error.syscall) + ' ' + String(error.code)
            : issue
      if (detail !== lastDiagnostic) console.warn('AiPro read:', detail)
      lastDiagnostic = detail
      return { ok: false, issue }
    }
  })
}
