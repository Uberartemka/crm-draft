import { holidayOn, type HolidayThemeId } from './holidays'

/** Один праздник — одна тема. Переносы сюда не попадают: у них нет theme. */

export type FestiveEffect =
  | 'new-year'
  | 'fireworks'
  | 'christmas'
  | 'defender'
  | 'tulips'
  | 'bliny'
  | 'flowers'
  | 'victory'
  | 'flags'
  | 'unity'

export type DecorMark = 'tree' | 'spark' | 'star' | 'flag' | 'tulip' | 'blin' | 'sun' | 'flower' | 'ribbon' | 'carnation'

export interface HolidayTheme {
  id: HolidayThemeId
  title: string
  icon: string
  effect: FestiveEffect
  decor: DecorMark[]
}

export const holidayThemes: Record<HolidayThemeId, HolidayTheme> = {
  'new-year': {
    id: 'new-year',
    title: 'Новый год: снег и ёлочки',
    icon: '🎄',
    effect: 'new-year',
    decor: ['tree', 'tree', 'spark'],
  },
  fireworks: {
    id: 'fireworks',
    title: '1 января: ёлки, снег и короткий салют',
    icon: '✨',
    effect: 'fireworks',
    decor: ['spark', 'tree', 'spark'],
  },
  christmas: {
    id: 'christmas',
    title: 'Рождество: звезда',
    icon: '⭐',
    effect: 'christmas',
    decor: ['star', 'star'],
  },
  defender: {
    id: 'defender',
    title: '23 февраля: красные звёзды и триколор',
    icon: '★',
    effect: 'defender',
    decor: ['star', 'flag', 'star'],
  },
  womens: {
    id: 'womens',
    title: '8 марта: тюльпаны, мимоза и лепестки',
    icon: '🌷',
    effect: 'tulips',
    decor: ['tulip', 'tulip', 'flower'],
  },
  maslenitsa: {
    id: 'maslenitsa',
    title: 'Масленица: блины и солнце',
    icon: '🥞',
    effect: 'bliny',
    decor: ['blin', 'sun', 'blin'],
  },
  spring: {
    id: 'spring',
    title: '1 мая: весенние цветы и листья',
    icon: '🌸',
    effect: 'flowers',
    decor: ['flower', 'flower', 'ribbon'],
  },
  victory: {
    id: 'victory',
    title: '9 мая: георгиевские ленты, гвоздики, флаги и салют',
    icon: '🎗',
    effect: 'victory',
    decor: ['ribbon', 'carnation', 'flag'],
  },
  russia: {
    id: 'russia',
    title: '12 июня: триколор',
    icon: '🇷🇺',
    effect: 'flags',
    decor: ['flag', 'flag', 'flag'],
  },
  unity: {
    id: 'unity',
    title: '4 ноября: ленты триколора поверх листьев',
    icon: '🇷🇺',
    effect: 'unity',
    decor: ['flag', 'ribbon', 'flag'],
  },
}

export function themeForDate(date: string): HolidayTheme | undefined {
  const holiday = holidayOn(date)
  if (!holiday || holiday.transfer || !holiday.theme) return undefined
  return holidayThemes[holiday.theme]
}
