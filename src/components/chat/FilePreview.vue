<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import type { ChatFile } from '../../data/chatStore'

const props = defineProps<{ file: ChatFile; selecting?: boolean }>()
const emit = defineEmits<{ open: [url: string] }>()

const failed = ref(false)
const thumb = ref('')
const pages = ref(props.file.pages || 0)

const ext = (props.file.name.split('.').pop() || '').toLowerCase()
const isImage = props.file.mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(ext)
const isPdf = props.file.mime === 'application/pdf' || ext === 'pdf'
const isText = ['txt', 'md', 'csv'].includes(ext) || props.file.mime.startsWith('text/')
const src = () => props.file.dataUrl || ''

function sizeLabel(size: number): string {
  if (size > 1024 * 1024) return `${(size / 1024 / 1024).toFixed(1)} МБ`
  return `${Math.max(1, Math.round(size / 1024))} КБ`
}

function tone(): string {
  if (isPdf) return 'pdf'
  if (['xls', 'xlsx', 'csv'].includes(ext)) return 'sheet'
  if (['doc', 'docx'].includes(ext)) return 'doc'
  if (isText) return 'text'
  return 'file'
}

function openImage(event: MouseEvent) {
  if (props.selecting) return
  event.stopPropagation()
  const url = src()
  if (url) emit('open', url)
}

function pdfBytes(url: string): Uint8Array | null {
  const comma = url.indexOf(',')
  if (!url.startsWith('data:') || comma < 0) return null
  const binary = atob(url.slice(comma + 1))
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytes
}

async function drawPdf() {
  const url = src()
  if (!url) {
    failed.value = true
    return
  }
  try {
    const pdfjs = await import('pdfjs-dist')
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href
    const bytes = pdfBytes(url)
    const task = pdfjs.getDocument(bytes ? { data: bytes } : { url })
    const pdf = await task.promise
    pages.value = pdf.numPages
    const page = await pdf.getPage(1)
    const base = page.getViewport({ scale: 1 })
    const scale = Math.min(320 / base.width, 320 / base.height, 2)
    const viewport = page.getViewport({ scale })
    const canvas = document.createElement('canvas')
    canvas.width = Math.ceil(viewport.width)
    canvas.height = Math.ceil(viewport.height)
    const context = canvas.getContext('2d')
    if (!context) throw new Error('canvas')
    await page.render({ canvasContext: context, viewport, canvas }).promise
    thumb.value = canvas.toDataURL('image/jpeg', 0.86)
  } catch {
    failed.value = true
  }
}

onMounted(() => { if (isPdf) void drawPdf() })
watch(() => props.file.dataUrl, () => { if (isPdf) void drawPdf() })
</script>

<template>
  <button v-if="isImage && src()" type="button" class="photo" @click="openImage">
    <img :src="src()" :alt="file.name" />
  </button>
  <button v-else-if="isPdf && thumb && !failed" type="button" class="photo pdf" @click="openImage">
    <img :src="thumb" :alt="file.name" />
    <span class="cap">{{ pages || 'PDF' }} стр. · {{ sizeLabel(file.size) }}</span>
  </button>
  <div v-else class="card" :class="tone()">
    <span class="badge">{{ ext || 'файл' }}</span>
    <b>{{ file.name }}</b>
    <small>{{ isPdf ? 'PDF' : file.mime || 'файл' }}<template v-if="pages"> · {{ pages }} стр.</template> · {{ sizeLabel(file.size) }}</small>
    <pre v-if="isText && file.snippet">{{ file.snippet }}</pre>
  </div>
</template>

<style scoped>
.photo { display: block; border: 0; padding: 0; background: transparent; max-width: min(320px, 100%); }
.photo img { display: block; max-width: min(320px, 100%); max-height: 320px; width: auto; height: auto; object-fit: contain; }
.pdf { position: relative; }
.cap { position: absolute; left: 8px; bottom: 8px; background: color-mix(in srgb, #000 55%, transparent); color: white; border-radius: 99px; padding: 2px 8px; font-size: 11px; }
.card { display: flex; flex-direction: column; gap: 2px; align-items: flex-start; min-width: 180px; max-width: 280px; padding: 8px; border-radius: 12px; background: color-mix(in srgb, var(--lead-bg) 88%, transparent); border: 1px solid var(--hairline); text-align: left; }
.badge { font-size: 10px; font-weight: 800; letter-spacing: 0.04em; text-transform: uppercase; border-radius: 6px; padding: 2px 6px; color: white; background: #5c6b7a; }
.pdf .badge, .card.pdf .badge { background: #c4473a; }
.card.sheet .badge { background: #1f7a4d; }
.card.doc .badge { background: #2c6eaf; }
.card.text .badge { background: #6b5b95; }
.card b { font-size: 13px; word-break: break-word; }
.card small, .card pre { color: var(--muted); font-size: 12px; }
.card pre { margin: 4px 0 0; white-space: pre-wrap; font: inherit; max-height: 4.8em; overflow: hidden; }
</style>
