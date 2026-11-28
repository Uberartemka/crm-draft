import { reactive } from 'vue'
import { activeStageIds, leads, messages, newStageIds, tasks, type Stage } from './mock'

export const crm = reactive({
  leads: structuredClone(leads),
  tasks: structuredClone(tasks),
  messages: structuredClone(messages),
  toast: '',
})

let toastTimer = 0

export function showToast(text: string) {
  crm.toast = text
  window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => {
    crm.toast = ''
  }, 2800)
}

export function setStage(id: string, stage: Stage) {
  const lead = crm.leads.find((item) => item.id === id)
  if (!lead) return
  const allowed = lead.board === 'new' ? newStageIds : activeStageIds
  if (!allowed.includes(stage)) return
  lead.stage = stage
}

export function toggleTask(id: string) {
  const task = crm.tasks.find((item) => item.id === id)
  if (!task) return
  task.done = !task.done
}

export function sendMessage(text: string) {
  const clean = text.trim()
  if (!clean) return
  const now = new Date()
  const hh = String(now.getHours()).padStart(2, '0')
  const mm = String(now.getMinutes()).padStart(2, '0')
  crm.messages.push({
    id: `local-${crm.messages.length + 1}`,
    managerId: 'kol',
    text: clean,
    at: `${hh}:${mm}`,
  })
}
