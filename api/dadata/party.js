/** ОКВЭД 2014: классы (2 знака) и частые коды. Ключи DaData сюда не попадают. */
const OKVED = {
  '01': 'Растениеводство и животноводство, охота',
  '02': 'Лесоводство и лесозаготовки',
  '03': 'Рыболовство и рыбоводство',
  '05': 'Добыча угля',
  '06': 'Добыча сырой нефти и природного газа',
  '07': 'Добыча металлических руд',
  '08': 'Добыча прочих полезных ископаемых',
  '09': 'Предоставление услуг в области добычи полезных ископаемых',
  '10': 'Производство пищевых продуктов',
  '11': 'Производство напитков',
  '13': 'Производство текстильных изделий',
  '14': 'Производство одежды',
  '16': 'Обработка древесины',
  '17': 'Производство бумаги и бумажных изделий',
  '18': 'Деятельность полиграфическая',
  '20': 'Производство химических веществ и химических продуктов',
  '21': 'Производство лекарственных средств',
  '22': 'Производство резиновых и пластмассовых изделий',
  '23': 'Производство прочей неметаллической минеральной продукции',
  '24': 'Производство металлургическое',
  '25': 'Производство готовых металлических изделий',
  '25.11': 'Производство строительных металлических конструкций',
  '25.62': 'Обработка металлических изделий механическая',
  '25.73': 'Производство инструмента',
  '25.99': 'Производство прочих готовых металлических изделий',
  '26': 'Производство компьютеров, электронных и оптических изделий',
  '27': 'Производство электрического оборудования',
  '28': 'Производство машин и оборудования',
  '28.15': 'Производство подшипников, зубчатых передач, элементов механических передач и приводов',
  '29': 'Производство автотранспортных средств',
  '30': 'Производство прочих транспортных средств и оборудования',
  '31': 'Производство мебели',
  '32': 'Производство прочих готовых изделий',
  '33': 'Ремонт и монтаж машин и оборудования',
  '35': 'Обеспечение электрической энергией, газом и паром',
  '36': 'Забор, очистка и распределение воды',
  '38': 'Сбор, обработка и утилизация отходов',
  '41': 'Строительство зданий',
  '42': 'Строительство инженерных сооружений',
  '43': 'Работы строительные специализированные',
  '45': 'Торговля оптовая и розничная автотранспортными средствами',
  '46': 'Торговля оптовая, кроме оптовой торговли автотранспортными средствами',
  '46.69': 'Торговля оптовая прочими машинами и оборудованием',
  '47': 'Торговля розничная, кроме торговли автотранспортными средствами',
  '49': 'Деятельность сухопутного и трубопроводного транспорта',
  '52': 'Складское хозяйство и вспомогательная транспортная деятельность',
  '53': 'Деятельность почтовой связи и курьерская деятельность',
  '55': 'Деятельность по предоставлению мест для временного проживания',
  '56': 'Деятельность по предоставлению продуктов питания и напитков',
  '58': 'Деятельность издательская',
  '61': 'Деятельность в сфере телекоммуникаций',
  '62': 'Разработка компьютерного программного обеспечения, консультационные услуги',
  '62.01': 'Разработка компьютерного программного обеспечения',
  '63': 'Деятельность в области информационных технологий',
  '64': 'Деятельность по предоставлению финансовых услуг',
  '64.19': 'Деятельность по предоставлению прочих финансовых услуг, кроме страхования и пенсионного обеспечения',
  '65': 'Страхование, перестрахование',
  '66': 'Деятельность вспомогательная в сфере финансовых услуг и страхования',
  '68': 'Операции с недвижимым имуществом',
  '69': 'Деятельность в области права и бухгалтерского учёта',
  '70': 'Деятельность головных офисов; консультирование по вопросам управления',
  '71': 'Деятельность в области архитектуры и инженерно-технического проектирования',
  '72': 'Научные исследования и разработки',
  '73': 'Деятельность рекламная и исследование конъюнктуры рынка',
  '73.1': 'Деятельность рекламная',
  '74': 'Деятельность профессиональная научная и техническая прочая',
  '77': 'Аренда и лизинг',
  '78': 'Деятельность по трудоустройству и подбору персонала',
  '79': 'Деятельность туристических агентств',
  '80': 'Деятельность по обеспечению безопасности и проведению расследований',
  '81': 'Деятельность по обслуживанию зданий и территорий',
  '82': 'Деятельность административно-хозяйственная',
  '84': 'Деятельность органов государственного управления',
  '85': 'Образование',
  '86': 'Деятельность в области здравоохранения',
  '93': 'Деятельность в области спорта, отдыха и развлечений',
  '94': 'Деятельность общественных организаций',
  '95': 'Ремонт компьютеров, предметов личного потребления и хозяйственно-бытового назначения',
  '96': 'Деятельность по предоставлению прочих персональных услуг',
}

export function industryOf(code, okveds) {
  if (Array.isArray(okveds) && okveds.length) {
    const main = okveds.find((row) => row && row.main) || okveds[0]
    if (main && main.name) return String(main.name)
  }
  const value = String(code || '').trim()
  if (!value) return ''
  if (OKVED[value]) return OKVED[value]
  const parts = value.split('.')
  if (parts.length > 2 && OKVED[`${parts[0]}.${parts[1]}`]) return OKVED[`${parts[0]}.${parts[1]}`]
  return OKVED[parts[0]] || ''
}

function siteOf(sites) {
  if (!Array.isArray(sites) || !sites.length) return ''
  const first = sites[0]
  if (typeof first === 'string') return first
  if (first && typeof first === 'object') return String(first.url || first.site || first.value || '')
  return ''
}

export function mapSuggestion(item) {
  const data = item && item.data ? item.data : {}
  const name = data.name || {}
  const address = data.address || {}
  const management = data.management || {}
  const state = data.state || {}
  return {
    value: item && item.value ? String(item.value) : '',
    legal_name: name.full_with_opf ? String(name.full_with_opf) : '',
    short_name: name.short_with_opf ? String(name.short_with_opf) : '',
    inn: data.inn ? String(data.inn) : '',
    kpp: data.kpp ? String(data.kpp) : '',
    ogrn: data.ogrn ? String(data.ogrn) : '',
    address: String(address.unrestricted_value || address.value || ''),
    city: address.data && address.data.city ? String(address.data.city) : '',
    okved: data.okved ? String(data.okved) : '',
    industry: industryOf(data.okved, data.okveds),
    site: siteOf(data.sites),
    director: management.name ? String(management.name) : '',
    director_post: management.post ? String(management.post) : '',
    status: state.status ? String(state.status) : '',
  }
}

function queryOf(req) {
  if (req.query && typeof req.query.q === 'string') return req.query.q.trim()
  if (req.query && Array.isArray(req.query.q) && req.query.q[0]) return String(req.query.q[0]).trim()
  try {
    const url = new URL(req.url || '', 'http://localhost')
    return (url.searchParams.get('q') || '').trim()
  } catch {
    return ''
  }
}

export default async function handler(req, res) {
  if (req.method && req.method !== 'GET') {
    res.status(405).json({ detail: 'Метод не поддерживается' })
    return
  }
  const q = queryOf(req)
  if (q.length < 2 || q.length > 120) {
    res.status(400).json({ detail: 'Запрос должен быть от 2 до 120 символов' })
    return
  }
  const key = process.env.DADATA_API_KEY
  if (!key) {
    res.status(503).json({ detail: 'DaData не настроена' })
    return
  }
  const byId = /^\d{10}$|^\d{12}$/.test(q)
  const url = byId
    ? 'https://suggestions.dadata.ru/suggestions/api/4_1/rs/findById/party'
    : 'https://suggestions.dadata.ru/suggestions/api/4_1/rs/suggest/party'
  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    Authorization: `Token ${key}`,
  }
  if (process.env.DADATA_SECRET_KEY) headers['X-Secret'] = process.env.DADATA_SECRET_KEY
  let response
  try {
    response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ query: q, count: byId ? 5 : 7 }),
    })
  } catch {
    res.status(502).json({ detail: 'DaData недоступна' })
    return
  }
  if (!response.ok) {
    let detail = `DaData ${response.status}`
    try {
      const body = await response.json()
      if (body && (body.detail || body.message)) detail = String(body.detail || body.message)
    } catch {
      /* тело ошибки не JSON */
    }
    res.status(response.status).json({ detail })
    return
  }
  const payload = await response.json()
  const list = Array.isArray(payload && payload.suggestions) ? payload.suggestions : []
  res.status(200).json(list.map(mapSuggestion))
}
