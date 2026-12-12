import { useState } from 'react'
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
import { TooltipProvider } from '@/components/ui/tooltip'
import { UsageState } from '@/components/business/usage-layout'
import { navigation } from './navigation'

function App(): React.JSX.Element {
  const [activeId, setActiveId] = useState<(typeof navigation)[number]['id']>(navigation[0].id)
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
          <Breadcrumb aria-label="当前位置">
            <BreadcrumbList>
              <BreadcrumbItem>
                <h1 id="workspace-title">
                  <BreadcrumbPage className="text-[0.8125rem] font-medium">
                    {activeSection.title}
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
                <div key={id} hidden={activeId !== id} className="h-full overflow-auto">
                  <Page visible={activeId === id} />
                </div>
              ))}
            </UsageState>
          </SidebarInset>
        </div>
      </SidebarProvider>
    </TooltipProvider>
  )
}

export default App
