<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import StockReveal from '../components/StockReveal.vue'
import CountUp from '../components/CountUp.vue'
import { companyFactor } from '../data/company'
import { bases, companyStock, dayLabel, inventory, snapshotDate, stockRow, stockTotals, type Basis, type StockRow } from '../data/warehouse'

const asOf = new Date(snapshotDate+'T00:00:00Z').toLocaleDateString('ru-RU',{day:'numeric', month:'long',year:'numeric',timeZone:'UTC'})
const warehouse = ref(''), group = ref<string[]>([]), brand = ref(''), search = ref('')
const route = useRoute()
watch(() => route.query.sku, sku => { search.value = typeof sku === 'string' ? sku : '' }, {immediate:true})
const basis = ref<Basis>('available'), threshold = ref(180)
const tab = ref<'balance'|'aging'|'movement'>('balance')
const page = ref(1), opened = ref(''), groupsOpen = ref(false)
const groupMenu = ref<HTMLElement>(), groupButton = ref<HTMLButtonElement>()
const groups = [...new Set(inventory.map(r => r.group))]
const brands = [...new Set(inventory.map(r => r.brand))]
const warehouses = [...new Set(inventory.map(r => r.warehouse))]
const filtered = computed(() => {
  const q = search.value.trim().toLocaleLowerCase('ru')
  return companyStock(companyFactor.value).filter(r => (!warehouse.value || r.warehouse === warehouse.value)
    && (!group.value.length || group.value.includes(r.group)) && (!brand.value || r.brand === brand.value)
    && (!q || (r.name+' '+r.sku).toLocaleLowerCase('ru').includes(q))).map(r => stockRow(r,basis.value,threshold.value))
})
const totals = computed(() => stockTotals(filtered.value))
const categories = computed(() => groups.map(name => ({name, total: stockTotals(filtered.value.filter(r => r.group === name))}))
  .filter(c => c.total.positions).sort((a,b) => (b.total.revenue ?? 0)-(a.total.revenue ?? 0)))
const agedByBuyer = computed(() => {
  const sums = new Map<string,{qty:number; count:number}>()
  for (const row of filtered.value) {
    if (!row.aged) continue
    const name = row.openingBuyer || 'Не указан в закупке'
    const value = sums.get(name) || {qty:0, count:0}
    value.qty += row.aged
    value.count++
    sums.set(name,value)
  }
  return [...sums].sort((a,b) => b[1].qty-a[1].qty)
})
const kpis = computed(() => {
  const s = totals.value
  return [
    {label:'Себестоимость к продаже', value:s.saleCost, unit:'₽', caption:bases[basis.value], digits:0},
    {label:'Валовая прибыль', value:s.profit, unit:'₽', caption:'Оценка по '+s.covered+' из '+s.sellable+' поз.', digits:0},
    {label:'Маржинальность', value:s.margin, unit:'%', caption:'Доля прибыли в оценённой выручке', digits:1},
  ]
})
const num = (n: number) => new Intl.NumberFormat('ru-RU',{maximumFractionDigits:1}).format(n)
const money = (n: number | null) => n == null ? '—' : num(n)+' ₽'
const keys = {
  name:'Наименование', qty:'В наличии', reserved:'Резерв', available:'К продаже', revenue:'Потенциал', profit:'Прибыль',
  age:'Возраст', aged:'От порога', agedCost:'Себестоимость', opening:'Было', received:'Приход', shipped:'Отгрузки', change:'Изменение',
}
type Key = keyof typeof keys
const views = {balance:'Остатки', aging:'Залежавшиеся', movement:'Движение'}
const columns = computed<Key[]>(() => tab.value === 'aging' ? ['name','age','aged','agedCost']
  : tab.value === 'movement' ? ['name','opening','received','shipped','change','qty'] : ['name','qty','reserved','available','revenue','profit'])
const sortKey = ref<Key>('revenue'), desc = ref(true)
function sortBy(key: Key) {
  desc.value = key === sortKey.value ? !desc.value : key !== 'name'
  sortKey.value = key
}
watch(tab, value => { sortKey.value = value === 'aging' ? 'age' : value === 'movement' ? 'change' : 'revenue'; desc.value = true })
const ranked = computed(() => filtered.value.filter(r => tab.value === 'aging' ? r.aged > 0 : tab.value === 'movement' ? r.received+r.shipped > 0 : r.qty > 0)
  .sort((a,b) => {
    const av = a[sortKey.value], bv = b[sortKey.value]
    if (av == null || bv == null) return av == null && bv == null ? 0 : av == null ? 1 : -1
    const cmp = typeof av === 'number' && typeof bv === 'number' ? av-bv : String(av).localeCompare(String(bv),'ru')
    return (desc.value ? -cmp : cmp) || a.sku.localeCompare(b.sku)
  }))
const pages = computed(() => Math.max(1,Math.ceil(ranked.value.length/10)))
const visible = computed(() => ranked.value.slice((page.value-1)*10,page.value*10))
watch([ranked],() => { page.value = 1; opened.value = '' })
watch(page, () => { opened.value = '' })
function field(row: StockRow, key: Key) {
  if (key === 'name') return row.name
  const n = row[key]
  if (n == null) return '—'
  if (['revenue','profit','agedCost'].includes(key)) return money(n)
  return (key === 'change' && n > 0 ? '+' : '')+num(n)+(key === 'age' ? ' дн.' : '')
}
function chooseCategory(name: string) { group.value = group.value.length === 1 && group.value[0] === name ? [] : [name] }
function closeGroup(event: PointerEvent) {
  if (groupMenu.value && !groupMenu.value.contains(event.target as Node)) groupsOpen.value = false
}
function escapeGroup() { groupsOpen.value = false; groupButton.value?.focus() }
const chart = computed(() => {
  const points = totals.value.trend
  if (points.some(n => n == null) || !totals.value.priced) return ''
  const values = points as number[], min = Math.min(...values), span = Math.max(...values)-min
  return values.map((n,i) => (i ? 'L' : 'M')+(3+i*49)+' '+(span ? 61-(n-min)/span*51 : 34).toFixed(1)).join(' ')
})
onMounted(() => {
  document.addEventListener('pointerdown', closeGroup)
})
onBeforeUnmount(() => { document.removeEventListener('pointerdown', closeGroup) })
</script>

<template>
  <div class="stock">
    <header class="stock-head"><div><h1>Склад</h1><p class="note">Демонстрационные данные · {{ asOf }}</p></div>
      <label>Склад<select v-model="warehouse"><option value="">Все склады</option><option v-for="w in warehouses" :key="w">{{ w }}</option></select></label>
    </header>
    <div class="filters">
      <div ref="groupMenu" class="group" @keydown.esc="escapeGroup">
        <button ref="groupButton" class="control" :aria-expanded="groupsOpen" aria-controls="stock-groups" @click="groupsOpen=!groupsOpen">{{ group.length ? group.join(', ') : 'Все группы' }} ▾</button>
        <div v-if="groupsOpen" id="stock-groups" class="group-menu">
          <label v-for="g in groups" :key="g"><input type="checkbox" v-model="group" :value="g">{{ g }}</label>
          <button @click="group=[];escapeGroup()">Все группы</button>
        </div>
      </div>
      <select aria-label="Бренд" v-model="brand"><option value="">Все бренды</option><option v-for="b in brands" :key="b">{{ b }}</option></select>
      <input v-model="search" aria-label="Поиск по наименованию или артикулу" type="search" placeholder="Товар или артикул">
      <label class="basis">Себестоимость<select v-model="basis"><option v-for="(label,k) in bases" :key="k" :value="k">{{ label }}</option></select></label>
    </div>

    <StockReveal v-slot="{shown}" class="hero" aria-label="Потенциал выручки">
      <div><h2>Потенциал выручки</h2><strong><template v-if="totals.revenue != null"><CountUp :value="shown ? totals.revenue : 0"/> ₽</template><template v-else>Нет оценки</template></strong>
        <p>Свободный остаток по розничным ценам · с ценой {{ totals.priced }} из {{ totals.sellable }} поз.</p></div>
      <figure v-if="chart"><figcaption>Потенциал за неделю</figcaption><svg viewBox="0 0 300 68" role="img" aria-label="Динамика потенциала с 22 по 28 ноября" preserveAspectRatio="none">
        <path d="M0 64H300 M0 37H300 M0 10H300" class="gridline"/><path :d="chart" class="trace" :class="{draw:shown}" pathLength="1"/>
      </svg><div class="axis"><span>22.11 · {{ money(totals.trend[0] ?? null) }}</span><span>28.11 · {{ money(totals.revenue) }}</span></div></figure>
    </StockReveal>
    <div class="kpis"><StockReveal v-slot="{shown}" v-for="k in kpis" :key="k.label" class="glass metric"><h2>{{ k.label }}</h2>
      <strong><template v-if="k.value != null"><CountUp :value="shown ? k.value : 0" :digits="k.digits"/> {{ k.unit }}</template><template v-else>Нет оценки</template></strong>
      <p class="note">{{ k.caption }}</p></StockReveal></div>

    <div class="breakdown"><StockReveal class="glass block"><h2>Потенциал по группам</h2>
      <p v-if="!categories.length" class="note">Нет позиций по выбранным фильтрам</p>
      <button v-for="c in categories" :key="c.name" class="bar" @click="chooseCategory(c.name)">
        <span>{{ c.name }}</span><b>{{ money(c.total.revenue) }}</b><i><em :style="{width:100*(c.total.revenue || 0)/(categories[0]?.total.revenue || 1)+'%'}"/></i>
      </button></StockReveal>
      <section class="glass block"><h2>Оценка запаса</h2>
        <dl><div><dt>Позиций в наличии</dt><dd>{{ totals.positions }} · эксклюзив {{ totals.exclusive }}</dd></div>
          <div><dt>На складе / в резерве</dt><dd>{{ num(totals.qty) }} / {{ num(totals.reserved) }} шт.</dd></div>
          <div><dt>Доступно к продаже</dt><dd>{{ num(totals.free) }} шт.</dd></div>
          <div><dt>Стоимость в рознице</dt><dd>{{ money(totals.retail) }}</dd></div>
          <div><dt>Известная себестоимость остатка</dt><dd>{{ money(totals.cost) }}</dd></div></dl>
      </section></div>

    <section class="glass block list">
      <div class="table-head"><h2>Позиции склада</h2><div class="tabs" aria-label="Вид отчёта">
        <button v-for="(label,t) in views" :key="t" :aria-pressed="tab===t" @click="tab=t">{{ label }}</button></div></div>
      <div v-if="tab==='aging'" class="tab-info">
        <label>Вне эксклюзива<select v-model="threshold"><option v-for="n in [90,180,365]" :key="n" :value="n">От {{ n }} дней</option></select></label>
        <span>{{ totals.aged }} поз. · {{ num(totals.agedQty) }} шт. · известная себестоимость {{ money(totals.agedCost) }}</span>
        <span v-if="totals.unknownAge">Требуют уточнения даты · {{ totals.unknownAge }} поз.</span>
      </div>
      <details v-if="tab==='aging' && agedByBuyer.length" class="buyer-list"><summary>По ответственным за закупку</summary><p v-for="[buyer, info] in agedByBuyer" :key="buyer">{{ buyer }} · {{ info.count }} поз. · {{ num(info.qty) }} шт.</p></details>
      <p v-if="tab==='movement'" class="note">С 22 по 28 ноября · изменение равно приходу за вычетом отгрузок</p>
      <div class="scroll"><table><thead><tr><th v-for="k in columns" :key="k" :aria-sort="sortKey===k ? (desc ? 'descending':'ascending') : 'none'">
        <button @click="sortBy(k)">{{ keys[k] }} <span aria-hidden="true">{{ sortKey===k ? (desc ? '↓':'↑') : '↕' }}</span></button></th></tr></thead>
        <tbody><template v-for="r in visible" :key="r.sku"><tr><td v-for="k in columns" :key="k">
          <button v-if="k==='name'" class="product" :aria-expanded="opened===r.sku" @click="opened=opened===r.sku?'':r.sku"><b>{{ r.name }}</b><small>{{ r.sku }} · {{ r.brand }}{{ r.restricted ? ' · Не для продажи' : '' }}</small></button>
          <template v-else>{{ field(r,k) }}</template></td></tr>
          <tr v-if="opened===r.sku"><td :colspan="columns.length"><div class="details">
            <section><h3>{{ r.warehouse }}</h3><p>{{ r.group }} · {{ r.exclusive ? 'Эксклюзив' : 'Вне эксклюзива' }}</p>
              <p>Розница за штуку · {{ money(r.retail) }}</p><p>Себестоимость за штуку · {{ money(r.unitCost) }} · {{ r.costSource }}</p>
              <p>Маржинальность · {{ r.margin == null ? 'Нет оценки' : num(r.margin)+' %' }}</p></section>
            <section><h3>Возраст остатка · оценка FIFO</h3>
              <p v-if="r.aged">Инициатор закупки залежавшегося остатка · {{ r.openingBuyer || 'Не указан' }}</p>
              <p v-for="(lot,i) in r.lots" :key="i">{{ lot.qty }} шт. · {{ lot.age == null ? 'Дата неизвестна' : lot.age+' дн.' }}</p>
            </section><section><h3>Движение за неделю</h3><p v-for="(m,i) in r.movements" :key="i" v-show="m">{{ dayLabel(i+1) }} · {{ m>0 ? 'Приход' : 'Отгрузка' }} · {{ Math.abs(m) }} шт.</p><p v-if="!r.received && !r.shipped">Движений не было</p></section>
          </div></td></tr></template></tbody>
      </table></div>
      <p v-if="!visible.length" class="note">В этой выборке позиций нет.</p>
      <footer><span>{{ ranked.length }} поз.</span><div v-if="pages>1"><button :disabled="page===1" @click="page--">Назад</button> {{ page }} / {{ pages }} <button :disabled="page===pages" @click="page++">Дальше</button></div></footer>
    </section>
  </div>
</template>

<style scoped>
.stock { max-width:1420px; margin:auto; display:grid; gap:18px; color:var(--ink); }
.stock h1,.stock h2,.stock h3,.stock p,.stock figure,.stock dl,.stock dd { margin:0 }
.stock h1 { font-size:clamp(30px,3vw,48px); line-height:1.04; letter-spacing:-.055em }
.stock h2 { font-size:18px; line-height:1.2; letter-spacing:-.035em }
.stock h3 { font-size:14px; margin-bottom:7px }
.stock-head,.filters,.table-head,.axis,.list footer { display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap }
.stock-head .note { margin-top:7px }
.stock label { display:flex; gap:8px; align-items:center; color:var(--muted); font-size:13px }
.filters { justify-content:flex-start; row-gap:8px }
.filters .basis { margin-left:auto }
.stock select,.control,.filters input[type=search],.list footer button { font:inherit; font-size:13px; font-weight:650; color:var(--ink); background:var(--lead-bg); border:1px solid var(--lead-line); border-radius:11px; padding:9px 12px; max-width:100% }
.stock select,.stock button { cursor:pointer }
.stock button:focus-visible { outline:2px solid var(--accent); outline-offset:2px }
.stock button:disabled { opacity:.4; cursor:default }
.group { position:relative }
.group-menu { position:absolute; top:calc(100% + 5px); left:0; z-index:6; background:var(--lead-bg); border:1px solid var(--lead-line); border-radius:14px; padding:12px 16px; box-shadow:var(--shadow); min-width:190px; display:grid; gap:9px }
.group-menu input { accent-color:var(--accent) }
.group-menu button { text-align:left; font-size:13px; color:var(--accent); border:0; background:none }
.hero,.metric,.block { min-width:0; border-radius:22px; padding:clamp(16px,2.1vw,30px) }
.hero { background:var(--solid); color:var(--solid-ink); display:grid; grid-template-columns:1.35fr 1fr; gap:25px; align-items:center; overflow:hidden }
.hero h2 { font-size:clamp(16px,1.6vw,23px); font-weight:600 }
.hero strong { display:block; font-size:clamp(38px,5.25vw,80px); letter-spacing:-.065em; line-height:1.18; font-variant-numeric:tabular-nums }
.hero p,.axis,.hero figcaption { font-size:12px; opacity:.85 }
.hero figure { min-width:0; padding:4px 2px }
.hero figcaption { margin-bottom:8px }
.hero svg { width:100%; height:84px; display:block; overflow:visible }
.gridline,.trace { fill:none; stroke:currentColor; vector-effect:non-scaling-stroke }
.gridline { opacity:.15 }
.trace { stroke-width:3; stroke-linecap:round; stroke-linejoin:round; clip-path:inset(-5px 100% -5px 0) }
.trace.draw { clip-path:inset(-5px -5px -5px 0); transition:clip-path 1.15s ease-out }
.kpis { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:14px }
.metric h2 { font-size:15px; color:var(--muted); font-weight:650 }
.metric strong { display:block; font-size:clamp(22px,2.55vw,42px); letter-spacing:-.055em; font-variant-numeric:tabular-nums; margin:4px 0 }
.breakdown { display:grid; grid-template-columns:1fr 1fr; gap:16px }
.block h2 { margin-bottom:15px }
.bar { border:0; width:100%; color:var(--ink); background:none; display:grid; grid-template-columns:1fr auto; text-align:left; gap:4px 12px; padding:5px 0; font:inherit; font-size:13px }
.bar i,.bar em { display:block; height:5px; border-radius:5px }
.bar i { grid-column:1/-1; background:var(--hairline); overflow:hidden }
.bar em { transform:scaleX(0); transform-origin:left; background:var(--bar); transition:width .4s ease, transform .8s ease }
.revealed .bar em { transform:scaleX(1) }
.stock dl div { display:flex; justify-content:space-between; gap:10px; align-items:baseline; padding:5px 0; border-bottom:1px solid var(--hairline); font-size:13px }
.stock dl div:last-child { border:0 }
.stock dt { color:var(--muted) }
.stock dd { font-weight:750; text-align:right }
.list { display:grid; gap:14px }
.table-head h2 { margin:0 }
.tabs { display:flex; flex-wrap:wrap; gap:3px; border-radius:12px; padding:4px; background:var(--field) }
.tabs button { border:0; background:transparent; color:var(--muted); border-radius:9px; padding:6px 12px; font:inherit; font-size:13px }
.tabs [aria-pressed=true] { color:var(--accent-ink); background:var(--accent) }
.tab-info { display:flex; flex-wrap:wrap; align-items:center; gap:12px; font-size:13px }
.buyer-list { font-size:13px; color:var(--muted) }
.buyer-list summary { cursor:pointer; font-weight:650 }
.buyer-list p { margin:5px 0 }
.scroll { min-width:0; overflow-x:auto }
.stock table { border-collapse:collapse; width:100%; text-align:right; font-size:13px; font-variant-numeric:tabular-nums }
.stock th,.stock td { border-bottom:1px solid var(--hairline); padding:9px 8px; white-space:nowrap }
.stock th:first-child,.stock td:first-child { text-align:left; padding-left:0 }
.stock th button,.product { border:0; background:none; color:var(--ink); padding:0; font:inherit }
.stock th button { font-size:12px; font-weight:650; color:var(--muted) }
.stock th[aria-sort=descending] button,.stock th[aria-sort=ascending] button { color:var(--ink) }
.product { display:grid; text-align:left; gap:2px }
.product small,.list footer,.details p { color:var(--muted); font-size:12px }
.product:hover b { text-decoration:underline }
.details { display:flex; flex-wrap:wrap; gap:14px 40px; padding:10px; white-space:normal; text-align:left; background:var(--field); border-radius:10px }
.list footer div { display:flex; gap:10px; align-items:center }
@media(max-width:850px) { .filters .basis { margin-left:0 } .stock { gap:12px } .hero,.metric,.block { padding:16px } }
@media(max-width:680px) { .hero,.breakdown,.kpis { grid-template-columns:1fr } .hero {gap:12px} .hero svg {height:50px} .stock-head label,.basis { flex-wrap:wrap } .stock-head {align-items:start} .group,.filters input {max-width:100%} .kpis {gap:7px} .metric { padding:12px 16px } .tabs button {padding:6px 8px} }
@media(prefers-reduced-motion:reduce) { .trace,.bar em { transition:none; clip-path:none; transform:none } }
</style>
