import { api } from './client'
import { isMockMode } from './mode'
import { chatState, type ChatMessage, type Conversation } from '../data/chatStore'

export type { ChatFile, ChatMessage, Conversation, Delivery, Role, SearchFilters } from '../data/chatStore'
export {
  ME, MAX_FILE, MAX_GROUP, MAX_TEXT, addMember, addTaskFromMessage, beginSelect, canAccess, canDeleteMessage, cancelSelect, chatById, chatState,
  closeChat, createGroup, deleteChat, deleteMessage, dmWith, editMessage, ensureDm, ensureLeadChat, forwardMessages, invitePerson, lastActivity, leaveChat, reopenChat,
  markChatRead, messagesOf, patchChat, personName, pinMessage, proposalPreview, removeMember, stripStrayTags, toggleChatPin,
  foldRu, retryMessage, searchDirectory, searchMessages, sendMessage, setRole, shareProposal, toggleReaction, totalUnread,
  unreadCount, visibleChats,
} from '../data/chatStore'

export const chatApi = {
  list: () => api.get<Conversation[]>('/api/chat/conversations'),
  messages: (id: string) => api.get<ChatMessage[]>(`/api/chat/conversations/${encodeURIComponent(id)}/messages`),
  send: (id: string, body: { text: string }) => api.post(`/api/chat/conversations/${encodeURIComponent(id)}/messages`, body),
  lead: (leadId: string) => api.get<ChatMessage[]>(`/api/chat/leads/${encodeURIComponent(leadId)}/messages`),
}

export function connectChatSocket(onEvent: (payload: unknown) => void): () => void {
  if (isMockMode() || typeof WebSocket === 'undefined') return () => {}
  let socket: WebSocket | null = null
  try {
    const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws'
    socket = new WebSocket(`${protocol}://${window.location.host}/ws/chat`)
    socket.onmessage = (event) => {
      try { onEvent(JSON.parse(String(event.data))) } catch { /* чужой кадр */ }
    }
    socket.onerror = () => { chatState.offline = true }
  } catch {
    socket = null
  }
  return () => socket?.close()
}

export async function hydrateLive(): Promise<boolean> {
  if (isMockMode()) return false
  try {
    const { data } = await chatApi.list()
    if (Array.isArray(data) && data.length) {
      chatState.chats = data
      return true
    }
  } catch { /* локальный черновик */ }
  return false
}
