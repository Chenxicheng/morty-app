import { lazy, Suspense, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SessionSkeleton } from '../../features/sessions/renderer/session-skeleton'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage
} from '@/components/ui/breadcrumb'
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider
} from '@/components/ui/sidebar'
import { TooltipProvider, Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip'
import { UsageState } from '@/components/business/usage-layout'
import { navigation } from './navigation'

const DetailPage = lazy(() => import('../../features/sessions/renderer/detail-page'))

function App(): React.JSX.Element {
  const [activeId, setActiveId] = useState<(typeof navigation)[number]['id']>(navigation[0].id)
  const [sessionId, setSessionId] = useState<string>()
  const reading = activeId === 'sessions' && sessionId !== undefined
  const activeSection = navigation.find((section) => section.id === activeId)!

  return (
    <TooltipProvider>
      <SidebarProvider className="h-svh flex-col bg-sidebar" enableKeyboardShortcut={false}>
        <header className="window-titlebar flex shrink-0 items-center gap-2 px-4 select-none">
          <span
            aria-hidden="true"
            data-slot="app-mark"
            className="inline-flex size-4 shrink-0 items-center justify-center text-lg leading-none font-black text-foreground"
          >
            A
          </span>
          {reading && (
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    className="[app-region:no-drag]"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="返回会话列表"
                    onClick={() => setSessionId(undefined)}
                  />
                }
              >
                <ArrowLeft />
              </TooltipTrigger>
              <TooltipContent>返回会话列表</TooltipContent>
            </Tooltip>
          )}
          <Breadcrumb className="min-w-0" aria-label="当前位置">
            <BreadcrumbList>
              <BreadcrumbItem className="min-w-0 max-w-full">
                <h1 id="workspace-title" className="min-w-0">
                  <BreadcrumbPage className="text-[0.8125rem] font-medium">
                    {reading ? (
                      <Tooltip>
                        <TooltipTrigger
                          render={
                            <span
                              tabIndex={0}
                              className="block max-w-[65vw] truncate [app-region:no-drag]"
                            />
                          }
                        >
                          会话-{sessionId}
                        </TooltipTrigger>
                        <TooltipContent>{sessionId}</TooltipContent>
                      </Tooltip>
                    ) : (
                      activeSection.title
                    )}
                  </BreadcrumbPage>
                </h1>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
        </header>
        <div className="flex min-h-0 flex-1">
          <Sidebar
            role="navigation"
            aria-label="主导航"
            collapsible="none"
            className="h-auto w-(--sidebar-width-icon)! shrink-0"
          >
            <SidebarContent>
              <SidebarGroup>
                <SidebarGroupContent className="px-0">
                  <SidebarMenu className="gap-1">
                    {navigation.map(({ id, title, icon: Icon }) => (
                      <SidebarMenuItem key={id}>
                        <SidebarMenuButton
                          aria-current={activeId === id ? 'page' : undefined}
                          isActive={activeId === id}
                          onClick={() => setActiveId(id)}
                          tooltip={{
                            children: title,
                            hidden: false,
                            className: 'motion-reduce:animate-none'
                          }}
                          className="px-2"
                        >
                          <Icon aria-hidden="true" />
                          <span className="sr-only">{title}</span>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    ))}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            </SidebarContent>
          </Sidebar>
          <SidebarInset
            aria-labelledby="workspace-title"
            className="min-w-0 overflow-auto rounded-tl-panel border bg-workspace"
          >
            <UsageState>
              {navigation.map(({ id, page: Page }) => (
                <div key={id} hidden={activeId !== id || reading} className="h-full overflow-auto">
                  <Page
                    visible={activeId === id}
                    reading={sessionId !== undefined}
                    onOpenSession={setSessionId}
                  />
                </div>
              ))}
              {sessionId !== undefined && (
                <div className="h-full" hidden={!reading}>
                  <Suspense fallback={<SessionSkeleton />}>
                    <DetailPage id={sessionId} visible={reading} />
                  </Suspense>
                </div>
              )}
            </UsageState>
          </SidebarInset>
        </div>
      </SidebarProvider>
    </TooltipProvider>
  )
}

export default App
