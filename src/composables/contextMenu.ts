import { nextTick, reactive } from 'vue'
import type { Router } from 'vue-router'
import { deals } from '../data/mock'
import { crm, openLead, openTask } from '../data/store'
import { mockGet } from '../data/proposals'
import { openLinkedDocument } from '../data/documents'
import {
  beginSelect,
  canDeleteMessage,
  chatById,
  chatState,
  closeChat,
  deleteMessage,
  ensureLeadChat,
  pinMessage,
  shareProposal,
  toggleChatPin,
} from '../port/chat'

export interface MenuItem {
  id: string
  label: string
  danger?: boolean
  run: () => void
}

export const contextMenu = reactive({
  open: false,
  x: 0,
  y: 0,
  items: [] as MenuItem[],
  active: 0,
})

export const menuBus = reactive({
  kind: '' as '' | 'day' | 'event',
  value: '',
  n: 0,
})

let router: Router | null = null
let pressTimer = 0
let pressX = 0
let pressY = 0
let pressTarget: EventTarget | null = null

let openedAt = 0

function close() {
  contextMenu.open = false
  contextMenu.items = []
}

function onWindowScroll() {
  if (!contextMenu.open) return
  if (performance.now() - openedAt < 180) return
  close()
}

export function closeContextMenu(): void {
  close()
}

export function openContextMenu(x: number, y: number, items: MenuItem[]): void {
  if (!items.length) return
  contextMenu.items = items
  contextMenu.x = x
  contextMenu.y = y
  contextMenu.active = 0
  contextMenu.open = true
  openedAt = performance.now()
  void nextTick(() => {
    const el = document.getElementById('app-context-menu')
    el?.focus({ preventScroll: true })
  })
}

function nativeAllowed(event: Event): boolean {
  if ('shiftKey' in event && event.shiftKey) return true
  const target = event.target
  if (!(target instanceof Element)) return false
  return Boolean(target.closest('input, textarea, select, [contenteditable="true"], .composer'))
}

function copy(text: string) {
  void navigator.clipboard?.writeText(text)
}

function leadItems(id: string): MenuItem[] {
  const deal = crm.deals.find((item) => item.id === id)
  return [
    { id: 'open', label: 'Открыть', run: () => openLead(id) },
    {
      id: 'chat',
      label: 'Открыть чат лида',
      run: () => {
        const chat = ensureLeadChat(id, deal?.company || id)
        void router?.push(`/chat/${chat.id}`)
      },
    },
    {
      id: 'task',
      label: 'Создать задачу',
      run: () => {
        const taskId = `ctx-${Date.now()}`
        crm.tasks.unshift({
          id: taskId,
          title: `Задача по ${deal?.company || id}`,
          kind: 'call',
          status: 'todo',
          dealId: id,
          due: '2026-12-02',
          managerId: 'kol',
          urgent: false,
        })
        openTask(taskId)
      },
    },
    { id: 'copy', label: 'Скопировать номер', run: () => copy(id) },
  ]
}

function taskItems(id: string): MenuItem[] {
  const task = crm.tasks.find((item) => item.id === id)
  return [
    { id: 'open', label: 'Открыть', run: () => openTask(id) },
    {
      id: 'done',
      label: 'Завершить',
      run: () => {
        if (task) task.status = 'done'
      },
    },
    { id: 'copy', label: 'Скопировать', run: () => copy(task?.title || id) },
  ]
}

function leadActivityItems(node: HTMLElement | null): MenuItem[] {
  const text = node?.dataset.ctxText || ''
  return [
    {
      id: 'reply',
      label: 'Ответить',
      run: () => node?.dispatchEvent(new CustomEvent('activity-reply', { bubbles: true })),
    },
    { id: 'copy', label: 'Скопировать текст', run: () => copy(text) },
  ]
}

function messageItems(id: string): MenuItem[] {
  const message = chatState.messages.find((item) => item.id === id)
  if (!message || message.deleted) return []
  const items: MenuItem[] = [
    { id: 'reply', label: 'Ответить', run: () => { chatState.replyToId = id } },
    {
      id: 'forward',
      label: 'Переслать',
      run: () => {
        chatState.selected = [id]
        chatState.forwardOpen = true
      },
    },
    { id: 'copy', label: 'Скопировать текст', run: () => copy(message.text) },
    { id: 'pin', label: message.pinned ? 'Открепить' : 'Закрепить', run: () => pinMessage(id) },
    {
      id: 'select',
      label: 'Выделить',
      run: () => beginSelect(id),
    },
  ]
  if (canDeleteMessage(message)) {
    items.push({
      id: 'delete',
      label: 'Удалить',
      danger: true,
      run: () => deleteMessage(id),
    })
  }
  return items
}

function proposalItems(id: string): MenuItem[] {
  const proposal = mockGet(Number(id))
  const leadId = proposal?.lead_id ? String(proposal.lead_id) : ''
  const label = proposal?.doc_type === 'invoice' ? `СЧ-2026/${proposal.id}` : `KP-${proposal?.seq_num || id}`
  return [
    { id: 'kp', label: 'Открыть КП', run: () => { void openLinkedDocument(Number(id), 'kp') } },
    { id: 'invoice', label: 'Открыть счёт', run: () => { void openLinkedDocument(Number(id), 'invoice') } },
    {
      id: 'share',
      label: 'Поделиться в чат',
      run: () => {
        const deal = deals.find((item) => item.id === leadId)
        const chat = leadId ? ensureLeadChat(leadId, deal?.company || proposal?.client_name || leadId) : chatById('general')
        if (!chat) return
        shareProposal(chat.id, Number(id), label, leadId || undefined)
        void router?.push(`/chat/${chat.id}`)
      },
    },
  ]
}

function chatItems(id: string): MenuItem[] {
  const chat = chatById(id)
  if (!chat) return []
  return [
    { id: 'open', label: 'Открыть', run: () => { chatState.activeId = id; void router?.push(`/chat/${id}`) } },
    { id: 'pin', label: chat.pinned ? 'Открепить' : 'Закрепить', run: () => toggleChatPin(id) },
    { id: 'close', label: 'Закрыть чат', run: () => { closeChat(id); if (chatState.activeId === id) { chatState.activeId = ''; void router?.push('/chat') } } },
  ]
}

function personItems(id: string): MenuItem[] {
  return [{
    id: 'open',
    label: 'Открыть',
    run: () => {
      chatState.activeId = `draft:${id}`
      void router?.push(`/chat/draft-${id}`)
    },
  }]
}

function dayItems(date: string): MenuItem[] {
  return [{
    id: 'add',
    label: 'Добавить событие',
    run: () => {
      menuBus.kind = 'day'
      menuBus.value = date
      menuBus.n += 1
      void router?.push('/calendar')
    },
  }]
}

function eventItems(id: string): MenuItem[] {
  return [{
    id: 'open',
    label: 'Открыть',
    run: () => {
      menuBus.kind = 'event'
      menuBus.value = id
      menuBus.n += 1
      void router?.push('/calendar')
    },
  }]
}

function linkItems(anchor: HTMLAnchorElement): MenuItem[] {
  const href = anchor.href
  return [
    { id: 'tab', label: 'Открыть в новой вкладке', run: () => window.open(href, '_blank', 'noopener') },
    { id: 'copy', label: 'Скопировать ссылку', run: () => copy(href) },
  ]
}

function fallbackItems(): MenuItem[] {
  const items: MenuItem[] = [
    { id: 'back', label: 'Назад', run: () => history.back() },
    { id: 'reload', label: 'Обновить', run: () => location.reload() },
  ]
  const selected = window.getSelection()?.toString().trim()
  if (selected) items.push({ id: 'copy', label: 'Скопировать', run: () => copy(selected) })
  return items
}

function itemsFor(target: Element): MenuItem[] {
  const ctx = target.closest('[data-ctx]')
  if (ctx instanceof HTMLElement) {
    const kind = ctx.dataset.ctx
    const id = ctx.dataset.ctxId || ''
    const date = ctx.dataset.ctxDate || ''
    if (kind === 'lead' && id) return leadItems(id)
    if (kind === 'task' && id) return taskItems(id)
    if (kind === 'message' && id) return messageItems(id)
    if (kind === 'lead-activity') return leadActivityItems(ctx instanceof HTMLElement ? ctx : null)
    if (kind === 'proposal' && id) return proposalItems(id)
    if (kind === 'day' && date) return dayItems(date)
    if (kind === 'event' && id) return eventItems(id)
    if (kind === 'chat' && id) return chatItems(id)
    if (kind === 'person' && id) return personItems(id)
  }
  const anchor = target.closest('a[href]')
  if (anchor instanceof HTMLAnchorElement && anchor.href) return linkItems(anchor)
  return fallbackItems()
}

function openFor(target: Element, x: number, y: number) {
  openContextMenu(x, y, itemsFor(target))
}

function onContext(event: MouseEvent) {
  if (nativeAllowed(event)) return
  event.preventDefault()
  const target = event.target
  if (!(target instanceof Element)) {
    openContextMenu(event.clientX, event.clientY, fallbackItems())
    return
  }
  openFor(target, event.clientX, event.clientY)
}

function cancelPress() {
  window.clearTimeout(pressTimer)
  pressTarget = null
}

function onPointerDown(event: PointerEvent) {
  if (contextMenu.open && event.target instanceof Node) {
    const menu = document.getElementById('app-context-menu')
    if (menu && !menu.contains(event.target)) close()
  }
  if (event.pointerType === 'mouse' || nativeAllowed(event)) return
  pressTarget = event.target
  pressX = event.clientX
  pressY = event.clientY
  window.clearTimeout(pressTimer)
  pressTimer = window.setTimeout(() => {
    const el = pressTarget instanceof Element ? pressTarget : null
    if (!el) return
    const message = el.closest('[data-ctx="message"]')
    if (message instanceof HTMLElement && message.dataset.ctxId) {
      beginSelect(message.dataset.ctxId)
      return
    }
    openFor(el, pressX, pressY)
  }, 520)
}

function onPointerMove(event: PointerEvent) {
  if (!pressTarget) return
  if (Math.hypot(event.clientX - pressX, event.clientY - pressY) > 10) cancelPress()
}

function onKey(event: KeyboardEvent) {
  if (!contextMenu.open) return
  const max = contextMenu.items.length - 1
    if (event.key === 'Escape') {
      event.preventDefault()
      close()
    return
  }
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    contextMenu.active = contextMenu.active >= max ? 0 : contextMenu.active + 1
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    contextMenu.active = contextMenu.active <= 0 ? max : contextMenu.active - 1
  } else if (event.key === 'Home') {
    event.preventDefault()
    contextMenu.active = 0
  } else if (event.key === 'End') {
    event.preventDefault()
    contextMenu.active = max
  } else if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    const item = contextMenu.items[contextMenu.active]
    close()
    item?.run()
  }
}

export function installContextMenu(nextRouter: Router): () => void {
  router = nextRouter
  document.addEventListener('contextmenu', onContext, true)
  document.addEventListener('pointerdown', onPointerDown, true)
  document.addEventListener('pointerup', cancelPress, true)
  document.addEventListener('pointercancel', cancelPress, true)
  document.addEventListener('pointermove', onPointerMove, true)
  window.addEventListener('scroll', onWindowScroll)
  window.addEventListener('keydown', onKey, true)
  return () => {
    document.removeEventListener('contextmenu', onContext, true)
    document.removeEventListener('pointerdown', onPointerDown, true)
    document.removeEventListener('pointerup', cancelPress, true)
    document.removeEventListener('pointercancel', cancelPress, true)
    document.removeEventListener('pointermove', onPointerMove, true)
    window.removeEventListener('scroll', onWindowScroll)
    window.removeEventListener('keydown', onKey, true)
  }
}

export function activateContextItem(index: number): void {
  const item = contextMenu.items[index]
  close()
  item?.run()
}
