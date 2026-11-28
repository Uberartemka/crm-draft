/** С 01.01.2026 ставка 22%. Цена в КП уже с налогом: доля «в том числе», сумму не увеличиваем.
 *  Совпадает с backend/services/invoice_service.py included_vat. На счёте строка НДС не печатается. */

export const VAT_PERCENT = 22

export function includedVat(total: number): number {
  const part = (total * VAT_PERCENT) / (100 + VAT_PERCENT)
  return Math.round(part * 100) / 100
}
