import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

function splitShadow(value) {
  const parts = []
  let depth = 0
  let start = 0
  for (let i = 0; i < value.length; i += 1) {
    const char = value[i]
    if (char === '(') depth += 1
    else if (char === ')') depth -= 1
    else if (char === ',' && depth === 0) {
      parts.push(value.slice(start, i).trim())
      start = i + 1
    }
  }
  parts.push(value.slice(start).trim())
  return parts.filter(Boolean)
}

function insetOnly(value) {
  const layers = splitShadow(value)
  return layers.length > 0 && layers.every((layer) => {
    const text = layer.toLowerCase().replace(/\s+/g, ' ')
    return text === 'none' || text.startsWith('inset')
  })
}

function rules(css) {
  const found = []
  const pattern = /([^{}]+)\{([^{}]*)\}/g
  let match = pattern.exec(css)
  while (match) {
    found.push({ selector: match[1].trim(), body: match[2] })
    match = pattern.exec(css)
  }
  return found
}

function check(css, label) {
  const hits = rules(css).filter((rule) => rule.selector.includes('.kanban-col') && /box-shadow\s*:/.test(rule.body))
  if (!hits.length) {
    console.error(`${label}: .kanban-col has no box-shadow override`)
    process.exitCode = 1
    return
  }
  for (const hit of hits) {
    const values = [...hit.body.matchAll(/box-shadow\s*:\s*([^;]+)/g)].map((item) => item[1].trim())
    for (const value of values) {
      if (!insetOnly(value)) {
        console.error(`${label}: ${hit.selector} casts an outer shadow (${value})`)
        process.exitCode = 1
      }
    }
  }
}

const target = process.argv[2]
if (target === '--dist') {
  const dir = 'dist/assets'
  const files = readdirSync(dir).filter((name) => name.endsWith('.css'))
  if (!files.length) {
    console.error('dist/assets has no CSS')
    process.exit(1)
  }
  for (const file of files) check(readFileSync(join(dir, file), 'utf8'), file)
} else {
  check(readFileSync(target || 'src/styles/global.css', 'utf8'), target || 'src/styles/global.css')
}

if (process.exitCode) process.exit(process.exitCode)
console.log('kanban column shadow ok')
