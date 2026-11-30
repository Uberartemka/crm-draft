export interface OrderLine {
  name: string
  article: string
  qty: number
  price: number
  line_sum: number
}

export interface Order {
  id: number
  lead_id: string
  number: string
  customer_name: string
  comment: string
  total: number
  paid: boolean
  status: 'new' | 'awaiting_shipment' | 'shipped'
  kind: 'kp' | 'invoice' | 'both'
  responsible: string
  created_at: string
  items: OrderLine[]
  source?: string
  invoice_issued?: boolean
  posted_1c?: boolean
  shipped_out?: boolean
}

/** Учебные заказы экрана реализации. Кабинет считает их количество. */
export const mockOrders: Order[] = [
  { id: 1, lead_id: 'L-2401', number: 'РЛ-8101', customer_name: 'ООО «Мок-Подшипник Север»', comment: 'DEMO-6204, 40 шт', total: 16800, paid: true, status: 'shipped', kind: 'both', responsible: 'Соколов', created_at: '2026-11-18', source: 'proposal', invoice_issued: true, posted_1c: true, shipped_out: true, items: [{ name: 'DEMO-6204 2RS', article: 'DEMO-6204', qty: 40, price: 420, line_sum: 16800 }] },
  { id: 2, lead_id: 'L-2402', number: 'РЛ-8102', customer_name: 'АО «Выдуманный Вал»', comment: 'Ролики, ждём склад', total: 18480, paid: false, status: 'awaiting_shipment', kind: 'invoice', responsible: 'Лебедев', created_at: '2026-11-22', invoice_issued: true, posted_1c: true, shipped_out: false, items: [{ name: 'Ролик мок-NU209', article: 'НУ-209', qty: 12, price: 1540, line_sum: 18480 }] },
  { id: 3, lead_id: 'L-2403', number: 'РЛ-8103', customer_name: 'ООО «Демо-Привод 17»', comment: 'Сальники, учебный счёт', total: 9000, paid: false, status: 'new', kind: 'kp', responsible: 'Никитин', created_at: '2026-11-25', invoice_issued: false, posted_1c: false, shipped_out: false, items: [{ name: 'Сальник учебный 45×62', article: 'САЛ-45', qty: 100, price: 90, line_sum: 9000 }] },
  { id: 4, lead_id: 'L-2425', number: 'РЛ-8104', customer_name: 'ООО «Тестовая Опора»', comment: 'Втулки, частично оплачено', total: 25200, paid: true, status: 'awaiting_shipment', kind: 'both', responsible: 'Морозова', created_at: '2026-11-12', source: 'proposal', invoice_issued: true, posted_1c: false, shipped_out: false, items: [{ name: 'Втулка «Облако-30»', article: 'ВТ-30', qty: 12, price: 2100, line_sum: 25200 }] },
  { id: 5, lead_id: 'L-2410', number: 'РЛ-8105', customer_name: 'ООО «Мок-Подшипник Север»', comment: 'Повторный счёт', total: 6720, paid: false, status: 'new', kind: 'invoice', responsible: 'Соколов', created_at: '2026-11-26', invoice_issued: true, posted_1c: false, shipped_out: false, items: [{ name: 'DEMO-6204 2RS', article: 'DEMO-6204', qty: 16, price: 420, line_sum: 6720 }] },
  { id: 6, lead_id: 'L-2407', number: 'РЛ-8106', customer_name: 'АО «Выдуманный Вал»', comment: 'Ролики на конвейер', total: 36960, paid: true, status: 'shipped', kind: 'invoice', responsible: 'Лебедев', created_at: '2026-10-30', invoice_issued: true, posted_1c: true, shipped_out: true, items: [{ name: 'Ролик мок-NU209', article: 'НУ-209', qty: 24, price: 1540, line_sum: 36960 }] },
]
