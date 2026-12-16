import type { AccentKind, SceneId } from '../types';
import { pad2 } from './calendar';
import { isLunarNewYearEve, lunarOf } from './lunar';

/**
 * 节日表：节日影响页眉徽标、当天祝词、背景点缀形态与强调色；
 * 仅少数节日额外固定主景（平安夜/圣诞用圣诞树，万圣夜用南瓜丰收），其余主景按日期轮换。
 *
 * 两类日期：
 * - `dates` 公历 'MM-DD'，每年固定；
 * - `lunar` 农历 'MM-DD'，由 solarlunar 换算，闰月不命中；
 * - `eve` 除夕，取腊月最后一天（廿九或三十）。
 *
 * 同一天公历与农历都命中时**公历优先**（如情人节与春节撞日只出公历徽标）。
 */
export interface Holiday {
  id: string;
  /** 页眉徽标文案 */
  label: string;
  en: string;
  /** 公历 'MM-DD'，可多个 */
  dates?: readonly string[];
  /** 农历 'MM-DD'，可多个 */
  lunar?: readonly string[];
  /** 除夕：农历腊月的最后一天 */
  eve?: boolean;
  /** 当天强制使用的背景点缀形态，覆盖每日随机结果 */
  accent?: AccentKind;
  /** 徽标与日期行的强调色 */
  tint?: string;
  /** 当天优先使用的祝词 */
  wish?: string;
  /** 节日当天覆盖页眉标题与中文副标题；缺省时沿用季节标题（冬季不再整季写圣诞） */
  heading?: { title: string; sub: string };
  /** 节日当天覆盖祝词落款英文 */
  wishTitle?: string;
  /** 当天固定使用的主景模板（缺省则按日期轮换） */
  sceneId?: SceneId;
}

export const HOLIDAYS: readonly Holiday[] = [
  {
    id: 'new-year',
    label: '元旦',
    en: 'New Year',
    dates: ['01-01'],
    accent: 'meteors',
    tint: '#4f8f97',
    wish: '愿新的一年，我们都有小小的欢喜。',
    heading: { title: 'Happy New Year', sub: '新年快乐' },
    wishTitle: 'HAPPY NEW YEAR'
  },
  {
    id: 'valentine',
    label: '情人节',
    en: "Valentine's Day",
    dates: ['02-14'],
    accent: 'bokeh',
    tint: '#c18092',
    wish: '愿你被爱包围，也学会去爱。'
  },
  {
    id: 'halloween',
    label: '万圣夜',
    en: 'Halloween',
    dates: ['10-31'],
    accent: 'meteors',
    tint: '#b5723f',
    wish: '今夜灯火温柔，糖果管够。',
    sceneId: 'autumn-harvest'
  },
  {
    id: 'christmas-eve',
    label: '平安夜',
    en: 'Christmas Eve',
    dates: ['12-24'],
    accent: 'aurora',
    tint: '#b2915a',
    wish: '愿平安喜乐，长伴左右。',
    heading: { title: 'Merry Christmas', sub: '平安喜乐' },
    wishTitle: 'MERRY CHRISTMAS',
    sceneId: 'winter-tree'
  },
  {
    id: 'christmas',
    label: '圣诞',
    en: 'Christmas',
    dates: ['12-25'],
    accent: 'bokeh',
    tint: '#b2915a',
    wish: '愿灯火可亲，愿来年胜意。',
    heading: { title: 'Merry Christmas', sub: '圣诞快乐' },
    wishTitle: 'MERRY CHRISTMAS',
    sceneId: 'winter-tree'
  },
  {
    id: 'new-year-eve',
    label: '跨年',
    en: "New Year's Eve",
    dates: ['12-31'],
    accent: 'meteors',
    tint: '#b2915a',
    wish: '愿今年所有相伴，都是明年最好的开始。',
    heading: { title: 'New Year’s Eve', sub: '辞旧迎新' },
    wishTitle: 'HAPPY NEW YEAR'
  },

  // 农历节日：日期由 solarlunar 换算，闰月不命中
  {
    id: 'chuxi',
    label: '除夕',
    en: "Chinese New Year's Eve",
    eve: true,
    accent: 'aurora',
    tint: '#b2915a',
    wish: '愿今夜灯火可亲，旧岁皆安。',
    heading: { title: 'New Year’s Eve', sub: '团圆守岁' },
    wishTitle: 'HAPPY NEW YEAR'
  },
  {
    id: 'spring-festival',
    label: '春节',
    en: 'Spring Festival',
    lunar: ['01-01'],
    accent: 'bokeh',
    tint: '#c0604a',
    wish: '愿新年胜旧年，岁岁常欢愉。',
    heading: { title: 'Happy New Year', sub: '新春快乐' },
    wishTitle: 'HAPPY SPRING FESTIVAL'
  },
  {
    id: 'lantern',
    label: '元宵',
    en: 'Lantern Festival',
    lunar: ['01-15'],
    accent: 'bokeh',
    tint: '#c18092',
    wish: '愿花好月圆，人间皆安。',
    heading: { title: 'Lantern Festival', sub: '元宵喜乐' }
  },
  {
    id: 'dragon-boat',
    label: '端午',
    en: 'Dragon Boat Festival',
    lunar: ['05-05'],
    accent: 'wind',
    tint: '#4f8f97',
    wish: '愿安康常伴，粽有欢喜。'
  },
  {
    id: 'qixi',
    label: '七夕',
    en: 'Qixi Festival',
    lunar: ['07-07'],
    accent: 'meteors',
    tint: '#c18092',
    wish: '愿我们一起，把平凡的日子过成细水长流。'
  },
  {
    id: 'mid-autumn',
    label: '中秋',
    en: 'Mid-Autumn Festival',
    lunar: ['08-15'],
    accent: 'bokeh',
    tint: '#b2915a',
    wish: '愿人长久，共婵娟。'
  },
  {
    id: 'double-ninth',
    label: '重阳',
    en: 'Double Ninth Festival',
    lunar: ['09-09'],
    accent: 'wind',
    tint: '#b5723f',
    wish: '愿久久安康，登高如愿。'
  },
  {
    id: 'laba',
    label: '腊八',
    en: 'Laba Festival',
    lunar: ['12-08'],
    tint: '#b5723f',
    wish: '愿一碗热粥，暖过整个冬天。'
  }
];

const BY_DATE = new Map<string, Holiday>();
const BY_LUNAR = new Map<string, Holiday>();
let EVE: Holiday | null = null;

for (const holiday of HOLIDAYS) {
  for (const date of holiday.dates ?? []) {
    if (!BY_DATE.has(date)) BY_DATE.set(date, holiday);
  }
  for (const date of holiday.lunar ?? []) {
    if (!BY_LUNAR.has(date)) BY_LUNAR.set(date, holiday);
  }
  if (holiday.eve && !EVE) EVE = holiday;
}

/** 按公历年月日查节日，无则 null；公历优先于农历 */
export function holidayOf(date: { year: number; month: number; day: number }): Holiday | null {
  const fixed = BY_DATE.get(`${pad2(date.month)}-${pad2(date.day)}`);
  if (fixed) return fixed;

  const lunar = lunarOf(date);
  if (!lunar || lunar.isLeap) return null;

  const lunarHit = BY_LUNAR.get(`${pad2(lunar.month)}-${pad2(lunar.day)}`);
  if (lunarHit) return lunarHit;

  return isLunarNewYearEve(date) ? EVE : null;
}
