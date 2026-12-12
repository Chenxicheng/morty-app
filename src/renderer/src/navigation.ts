import { LayoutGridIcon, MessagesSquareIcon } from 'lucide-react'
import SessionsPage from '../../features/sessions/renderer/sessions-page'
import OverviewPage from '../../features/token-overview/renderer/overview-page'

export const navigation = [
  { id: 'overview', title: '概览', icon: LayoutGridIcon, page: OverviewPage },
  { id: 'sessions', title: '会话', icon: MessagesSquareIcon, page: SessionsPage }
] as const
