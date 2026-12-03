import { computed, ref, watch, type Ref } from 'vue'
import { calls as demoJournal, managerById, type Deal } from '../data/mock'
import { leadCardApi } from '../port/leadCardApi'
import { session } from '../port/session'

interface CallRow {
  id: string
  when: string
  kind: string
  author: string
  summary: string
  next: string
  transcript: string
  note: string
  missed: boolean
  pending: boolean
}

function formatWhen(raw: string) {
  if (!raw || /^\d{2}\.\d{2}\.\d{4}/.test(raw)) return raw
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw.split('-').reverse().join('.')
  const iso = raw.replace(' ', 'T')
  const date = new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(iso) ? iso : iso + 'Z')
  return Number.isNaN(date.getTime()) ? raw : date.toLocaleString('ru-RU', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
}

export function useLeadCalls(id: Ref<number | null>, deal: Ref<Deal | null>, section: Ref<string>) {
  const journal = ref<CallRow[]>([])
  const error = ref(false)
  const loading = ref(false)
  const query = ref('')
  watch([id, () => deal.value?.id, () => session.token, () => session.user?.id], () => {
    journal.value = []
    error.value = false
    loading.value = false
    query.value = ''
  }, { flush: 'sync' })

  watch([id, () => session.token, () => session.user?.id, () => section.value === 'calls'], ([leadId, , , open], _, onCleanup) => {
    if (leadId === null) return
    let active = true
    let timer = 0
    onCleanup(() => { active = false; window.clearTimeout(timer) })
    async function load(lead: number) {
      loading.value = true
      const rows = await leadCardApi.calls(lead)
      if (!active) return
      loading.value = false
      error.value = !Array.isArray(rows)
      if (Array.isArray(rows)) {
        journal.value = rows.filter((row) => row.lead_id === lead).map((row) => ({
          id: 'call-' + row.id,
          when: formatWhen(row.call_date || row.created_at || ''),
          kind: ({ incoming: 'Входящий', outgoing: 'Исходящий', internal: 'Внутренний' })[row.direction] || 'Звонок',
          author: row.user_name || '',
          summary: row.analysis?.summary?.trim() || '',
          next: row.analysis?.next_step?.trim() || '',
          transcript: row.transcript?.trim() || '',
          note: row.notes?.trim() || '',
          missed: row.status === 'no_answer',
          pending: row.status === 'processing',
        }))
      }
      if (open) timer = window.setTimeout(() => void load(lead), 30000)
    }
    void load(leadId)
  }, { immediate: true })

  const calls = computed<CallRow[]>(() => {
    if (id.value !== null) return journal.value
    return demoJournal.filter((row) => row.leadId && row.leadId === deal.value?.id).map((row) => ({
      id: row.id, when: row.day + '.2026, ' + row.at, kind: row.direction === 'in' ? 'Входящий' : 'Исходящий',
      author: managerById(row.managerId).full, summary: row.summary, next: row.next, transcript: '', note: '', missed: Boolean(row.missed), pending: false,
    }))
  })
  const visible = computed(() => {
    const term = query.value.trim().toLocaleLowerCase('ru')
    return calls.value.filter((row) => [row.kind, row.when, row.author, row.summary, row.next, row.transcript, row.note]
      .some((value) => value.toLocaleLowerCase('ru').includes(term)))
  })
  return { calls, query, visible, loading, error }
}
