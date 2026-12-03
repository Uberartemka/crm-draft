type LeadFieldValue = string | boolean | number

function key(id: string) {
  return `crm-demo-lead:${id}`
}

export function readDemoLeadEdits(id: string): Record<string, LeadFieldValue> {
  try {
    return JSON.parse(localStorage.getItem(key(id)) || '{}') ?? {}
  } catch {
    return {}
  }
}

export function saveDemoLeadEdit(id: string, field: string, value: LeadFieldValue): boolean {
  try {
    localStorage.setItem(key(id), JSON.stringify({ ...readDemoLeadEdits(id), [field]: value }))
    return true
  } catch {
    return false
  }
}

export function demoLeadTitle(id: string, company: string): string {
  const saved = readDemoLeadEdits(id).name
  return typeof saved === 'string' ? saved : company.replace(/^(ООО|АО|ЗАО|ИП) /, '').replace(/[«»]/g, '')
}
