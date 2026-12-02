import { LayoutGridIcon, MessagesSquareIcon } from 'lucide-react'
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
import appIcon from '../../../build/icon.svg'

const sections = [
  { title: '概览', icon: LayoutGridIcon },
  { title: '会话', icon: MessagesSquareIcon }
] as const

function App(): React.JSX.Element {
  const [activeSection, setActiveSection] = useState<(typeof sections)[number]['title']>('会话')

  return (
    <TooltipProvider>
      <SidebarProvider className="h-svh flex-col bg-sidebar" enableKeyboardShortcut={false}>
        <header className="window-titlebar flex shrink-0 items-center gap-2 px-4 select-none">
          <img src={appIcon} alt="" className="size-4 shrink-0" />
          <Breadcrumb aria-label="当前位置">
            <BreadcrumbList>
              <BreadcrumbItem>
                <h1 id="workspace-title">
                  <BreadcrumbPage className="text-[0.8125rem] font-medium">
                    {activeSection}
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
                    {sections.map(({ title, icon: Icon }) => (
                      <SidebarMenuItem key={title}>
                        <SidebarMenuButton
                          aria-current={activeSection === title ? 'page' : undefined}
                          isActive={activeSection === title}
                          onClick={() => setActiveSection(title)}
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
            className="min-w-0 overflow-auto rounded-tl-panel border"
          />
        </div>
      </SidebarProvider>
    </TooltipProvider>
  )
}

export default App
