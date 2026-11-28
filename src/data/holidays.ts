/** Нерабочие дни РФ на 2026–2027: ст. 112 ТК и переносы
 *  постановлений Правительства от 24.09.2025 № 1466 и от 17.09.2026 № 1187,
 *  плюс перенос выходного, совпавшего с праздником, на следующий рабочий день. */

export type HolidayThemeId =
  | 'new-year'
  | 'fireworks'
  | 'christmas'
  | 'defender'
  | 'womens'
  | 'maslenitsa'
  | 'spring'
  | 'victory'
  | 'russia'
  | 'unity'

export interface Holiday {
  date: string
  name: string
  transfer?: boolean
  unofficial?: boolean
  theme?: HolidayThemeId
}

export const holidays: Holiday[] = [
  { date: '2026-01-01', name: 'Новогодние каникулы', theme: 'fireworks' },
  { date: '2026-01-02', name: 'Новогодние каникулы', theme: 'new-year' },
  { date: '2026-01-03', name: 'Новогодние каникулы', theme: 'new-year' },
  { date: '2026-01-04', name: 'Новогодние каникулы', theme: 'new-year' },
  { date: '2026-01-05', name: 'Новогодние каникулы', theme: 'new-year' },
  { date: '2026-01-06', name: 'Новогодние каникулы', theme: 'new-year' },
  { date: '2026-01-07', name: 'Рождество Христово', theme: 'christmas' },
  { date: '2026-01-08', name: 'Новогодние каникулы', theme: 'new-year' },
  { date: '2026-01-09', name: 'Перенос с 3 января', transfer: true },
  { date: '2026-02-16', name: 'Масленица', unofficial: true, theme: 'maslenitsa' },
  { date: '2026-02-17', name: 'Масленица', unofficial: true, theme: 'maslenitsa' },
  { date: '2026-02-18', name: 'Масленица', unofficial: true, theme: 'maslenitsa' },
  { date: '2026-02-19', name: 'Масленица', unofficial: true, theme: 'maslenitsa' },
  { date: '2026-02-20', name: 'Масленица', unofficial: true, theme: 'maslenitsa' },
  { date: '2026-02-21', name: 'Масленица', unofficial: true, theme: 'maslenitsa' },
  { date: '2026-02-22', name: 'Масленица', unofficial: true, theme: 'maslenitsa' },
  { date: '2026-02-23', name: 'День защитника Отечества', theme: 'defender' },
  { date: '2026-03-08', name: 'Международный женский день', theme: 'womens' },
  { date: '2026-03-09', name: 'Перенос с 8 марта', transfer: true },
  { date: '2026-05-01', name: 'Праздник Весны и Труда', theme: 'spring' },
  { date: '2026-05-09', name: 'День Победы', theme: 'victory' },
  { date: '2026-05-11', name: 'Перенос с 9 мая', transfer: true },
  { date: '2026-06-12', name: 'День России', theme: 'russia' },
  { date: '2026-11-04', name: 'День народного единства', theme: 'unity' },
  { date: '2026-12-31', name: 'Перенос с 4 января', transfer: true },

  { date: '2027-01-01', name: 'Новогодние каникулы', theme: 'fireworks' },
  { date: '2027-01-02', name: 'Новогодние каникулы', theme: 'new-year' },
  { date: '2027-01-03', name: 'Новогодние каникулы', theme: 'new-year' },
  { date: '2027-01-04', name: 'Новогодние каникулы', theme: 'new-year' },
  { date: '2027-01-05', name: 'Новогодние каникулы', theme: 'new-year' },
  { date: '2027-01-06', name: 'Новогодние каникулы', theme: 'new-year' },
  { date: '2027-01-07', name: 'Рождество Христово', theme: 'christmas' },
  { date: '2027-01-08', name: 'Новогодние каникулы', theme: 'new-year' },
  { date: '2027-02-22', name: 'Перенос с 20 февраля', transfer: true },
  { date: '2027-02-23', name: 'День защитника Отечества', theme: 'defender' },
  { date: '2027-03-08', name: 'Международный женский день', theme: 'womens' },
  { date: '2027-03-09', name: 'Масленица', unofficial: true, theme: 'maslenitsa' },
  { date: '2027-03-10', name: 'Масленица', unofficial: true, theme: 'maslenitsa' },
  { date: '2027-03-11', name: 'Масленица', unofficial: true, theme: 'maslenitsa' },
  { date: '2027-03-12', name: 'Масленица', unofficial: true, theme: 'maslenitsa' },
  { date: '2027-03-13', name: 'Масленица', unofficial: true, theme: 'maslenitsa' },
  { date: '2027-03-14', name: 'Масленица', unofficial: true, theme: 'maslenitsa' },
  { date: '2027-05-01', name: 'Праздник Весны и Труда', theme: 'spring' },
  { date: '2027-05-03', name: 'Перенос с 1 мая', transfer: true },
  { date: '2027-05-09', name: 'День Победы', theme: 'victory' },
  { date: '2027-05-10', name: 'Перенос с 9 мая', transfer: true },
  { date: '2027-06-12', name: 'День России', theme: 'russia' },
  { date: '2027-06-14', name: 'Перенос с 12 июня', transfer: true },
  { date: '2027-11-04', name: 'День народного единства', theme: 'unity' },
  { date: '2027-11-05', name: 'Перенос со 2 января', transfer: true },
  { date: '2027-12-31', name: 'Перенос с 3 января', transfer: true },
]

const byDate = new Map<string, Holiday>()
for (const item of holidays) {
  const previous = byDate.get(item.date)
  if (previous && !previous.unofficial && item.unofficial) continue
  if (previous?.unofficial && !item.unofficial) {
    byDate.set(item.date, item)
    continue
  }
  if (!previous) byDate.set(item.date, item)
}

export function holidayOn(date: string): Holiday | undefined {
  return byDate.get(date)
}
