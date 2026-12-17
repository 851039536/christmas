import { SEASONS } from '../config';
import type { DayInfo, SceneId, SceneRef } from '../types';
import { holidayOf } from './holidays';
import { hashSeed, mulberry32, pick, shuffle } from './random';
import { winterPhotoSlotCount } from './scenePhotoSlots';

/**
 * 冬季圣诞故事：固定 8 幕（树 → 雪人 → 花环 → 小屋 → 炉火 → 雪橇 → 小镇 → 提灯），
 * 每幕场景变体、旁白由日期种子决定；照片按跨幕轮转队列分配到各幕的场景槽位
 * （同一幕不重复，图池不足时余下槽位回落）。
 * 同一天 + 同一图池 + 同一轮次（wave）结果完全一致。
 */

const LINE_SALT = 0x5bd1e995;
const SCENE_SALT = 0x57a0b1;
const PHOTO_SALT = 0x1b873593;
const WAVE_SALT = 0x9e3779b1;

export type StoryActId =
  | 'light'
  | 'company'
  | 'gather'
  | 'haven'
  | 'hearth'
  | 'gift'
  | 'village'
  | 'vigil';

export interface StoryAct {
  id: StoryActId;
  /** 幕标题，如「第一幕 · 点亮」 */
  label: string;
  scene: SceneRef;
  narration: string;
  /** 本幕场景的照片槽位数 */
  maxSlots: number;
  /** 与场景照片槽位下标对齐；null 表示该槽位走手绘回落 */
  photos: (string | null)[];
}

export interface WinterStoryPlan {
  day: DayInfo;
  acts: StoryAct[];
  /** 收尾祝词，与 buildDayPlan 的祝词规则一致（节日优先） */
  wish: string;
  /** 故事里实际出现的不同照片数 */
  distinctPhotos: number;
}

type WinterSceneId = Extract<SceneId, `winter-${string}`>;

const SCENE_LINES: Record<WinterSceneId, readonly string[]> = {
  'winter-tree': [
    '夜色落下来，先把第一盏灯点亮。',
    '树梢的星星亮了，像在等谁回家。',
    '把心愿挂上枝头，雪就轻轻落下来了。'
  ],
  'winter-snowman': [
    '雪人围着围巾，替我们守着门口的小小欢喜。',
    '雪落得很慢，慢到能听见彼此的笑声。'
  ],
  'winter-wreath': [
    '花环挂上门，把一整年的相遇围成一个圆。',
    '松枝和红果挨在一起，冬天就不冷了。'
  ],
  'winter-cottage': [
    '小屋的窗亮了，那是有人在自己的灯下等你。',
    '烟囱冒着热气，雪落在屋檐上，像一句轻声的晚安。'
  ],
  'winter-sleigh': [
    '装满礼物的雪橇停在雪地里，每一份都写着名字。',
    '把想说的话包进礼物里，让风替我们送过去。'
  ],
  'winter-lantern': [
    '提灯亮着，雪夜再长，也有一小团暖光陪着。',
    '灯在雪地里亮着，照见回家的路，也照见来年的春天。'
  ],
  'winter-hearth': [
    '炉火噼啪作响，把一路的风雪都烘成了暖意。',
    '壁炉上的相框里，住着我们最想留住的冬天。',
    '柴火添了一把，茶香漫开，冬天就坐到了身边。'
  ],
  'winter-village': [
    '远处的小镇亮起一盏盏灯，每扇窗里都等着一个归人。',
    '雪落在屋顶上，灯火一盏一盏连成了星河。',
    '沿着灯火往回走，总有一扇窗为你留着光。'
  ]
};

/** 平安夜 / 圣诞日的固定开场与收尾旁白；其余冬季节日沿用节日祝词 */
const HOLIDAY_LINES: Record<string, { opening: string; closing: string }> = {
  'christmas-eve': {
    opening: '今夜是平安夜，把第一盏灯点亮，把想念挂上树梢。',
    closing: '愿平安喜乐，长伴左右。'
  },
  christmas: {
    opening: '圣诞快乐。树上的每一张照片，都是今年最想留住的光。',
    closing: '愿灯火可亲，愿来年胜意。'
  }
};

const ACT_IDS: readonly StoryActId[] = [
  'light',
  'company',
  'gather',
  'haven',
  'hearth',
  'gift',
  'village',
  'vigil'
];
const ACT_LABELS: readonly string[] = [
  '第一幕 · 点亮',
  '第二幕 · 相伴',
  '第三幕 · 团圆',
  '第四幕 · 归处',
  '第五幕 · 炉火',
  '第六幕 · 赠礼',
  '第七幕 · 灯火',
  '第八幕 · 守夜'
];
const STORY_SCENES: readonly WinterSceneId[] = [
  'winter-tree',
  'winter-snowman',
  'winter-wreath',
  'winter-cottage',
  'winter-hearth',
  'winter-sleigh',
  'winter-village',
  'winter-lantern'
];

/**
 * 跨幕轮转分配照片：
 * - 图池为空时全部为 null；
 * - 第一轮每幕先各取 1 张，之后逐轮补满各幕其余槽位（保证每幕至少 1 张、同幕不重复）；
 * - 队列按图池洗牌后依次取用，耗尽再重洗；wave 让每轮故事从不同的照片开始。
 */
export function allocateStoryPhotos(
  pool: readonly string[],
  slotCounts: readonly number[],
  rng: () => number,
  wave = 0
): (string | null)[][] {
  const result = slotCounts.map((count) =>
    Array.from({ length: count }, () => null as string | null)
  );
  if (!pool.length || !slotCounts.some((count) => count > 0)) return result;

  let queue: string[] = [];
  let cursor = 0;
  let last: string | null = null;
  let firstRefill = true;

  const refill = (): void => {
    queue = shuffle(rng, pool);
    if (firstRefill && wave > 0 && pool.length > 1) {
      const shift = wave % pool.length;
      queue = [...queue.slice(shift), ...queue.slice(0, shift)];
    } else if (pool.length > 1 && last !== null && queue[0] === last) {
      queue.push(queue.shift() as string);
    }
    cursor = 0;
    firstRefill = false;
  };

  const takeUnused = (taken: Set<string>): string | null => {
    for (let tries = 0; tries <= pool.length; tries++) {
      if (cursor >= queue.length) refill();
      const candidate = queue[cursor++];
      if (!taken.has(candidate)) {
        taken.add(candidate);
        last = candidate;
        return candidate;
      }
    }
    return null;
  };

  const takenByAct = slotCounts.map(() => new Set<string>());
  const maxSlots = Math.max(0, ...slotCounts);
  for (let slotIndex = 0; slotIndex < maxSlots; slotIndex++) {
    for (let actIndex = 0; actIndex < slotCounts.length; actIndex++) {
      if (slotIndex >= slotCounts[actIndex]) continue;
      const taken = takenByAct[actIndex];
      // 本幕已经用遍了图池里所有不同的照片，余下槽位留空走回落
      if (taken.size >= pool.length) continue;
      const candidate = takeUnused(taken);
      if (candidate !== null) result[actIndex][slotIndex] = candidate;
    }
  }

  return result;
}

/** 日期 + 图池 + 轮次 → 当天的 8 幕圣诞故事 */
export function buildWinterStory(
  day: DayInfo,
  pool: readonly string[],
  wave = 0
): WinterStoryPlan {
  const holiday = holidayOf(day);
  // 祝词随机流与 buildDayPlan 保持一致：先保留一个随机位再挑祝词
  const root = mulberry32(day.seed);
  root();
  const wish = holiday?.wish ?? pick(root, SEASONS.winter.wish);

  const sceneIds: readonly WinterSceneId[] = STORY_SCENES;
  const lineRng = mulberry32(hashSeed(day.seed ^ LINE_SALT));
  const lines = sceneIds.map((id) => pick(lineRng, SCENE_LINES[id]));
  const holidayLines = holiday ? HOLIDAY_LINES[holiday.id] : undefined;
  if (holidayLines) {
    lines[0] = holidayLines.opening;
    lines[lines.length - 1] = holidayLines.closing;
  }

  const photoRng = mulberry32(
    hashSeed(day.seed ^ PHOTO_SALT ^ Math.imul(wave + 1, WAVE_SALT))
  );
  const sceneSeeds = sceneIds.map((_, index) =>
    hashSeed(day.seed ^ SCENE_SALT ^ Math.imul(index + 1, 0x9e3779b9))
  );
  const slotCounts = sceneIds.map((id) => winterPhotoSlotCount(id));
  const allocation = allocateStoryPhotos(pool, slotCounts, photoRng, wave);

  const acts: StoryAct[] = sceneIds.map((id, index) => ({
    id: ACT_IDS[index],
    label: ACT_LABELS[index],
    scene: { id, seed: sceneSeeds[index] },
    narration: lines[index],
    maxSlots: slotCounts[index],
    photos: allocation[index]
  }));

  const distinctPhotos = new Set(
    allocation.flat().filter((src): src is string => Boolean(src))
  ).size;

  return { day, acts, wish, distinctPhotos };
}
