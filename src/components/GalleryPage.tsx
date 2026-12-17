import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { SEASONS } from '../config';
import { dayInfo, pad2 } from '../lib/calendar';
import { applySurfaceTheme, setPageTitle, themeForMonth } from '../lib/pageTheme';
import { STATIC_PHOTOS } from '../lib/photos';
import { hashSeed } from '../lib/random';
import { winterPhotoSlotCount } from '../lib/scenePhotoSlots';
import type { AnimPreset, SceneId, Season } from '../types';
import { useBodyLive } from '../hooks/useBodyLive';
import { buildScene } from './scenes/templates/registry';
import { SeasonScene } from './SeasonScene';
import { ScrollProgress } from './ScrollProgress';

interface Props {
  /** #/scenes/spring 等指定季节；为空时跟随当前日期的季节 */
  season?: Season | undefined;
  /** 是否为当前活动页面：只有活动页可以写页签标题 */
  active: boolean;
  pageRef: RefObject<HTMLDivElement | null>;
}

const SEASON_ORDER: readonly Season[] = ['spring', 'summer', 'autumn', 'winter'];
const SEASON_MONTH: Record<Season, number> = { spring: 4, summer: 7, autumn: 10, winter: 12 };
const SEASON_SALT: Record<Season, number> = {
  spring: 0x11a3,
  summer: 0x22b7,
  autumn: 0x33c9,
  winter: 0x44db
};

/** 图鉴里的缩略场景用固定的动画预设，不参与每日随机 */
const GALLERY_ANIM: AnimPreset = {
  titleStep: 0.04,
  enter: 'scale',
  stagger: 0.16,
  floatDur: 9,
  floatAmp: 4,
  tilt: 3,
  drawOrder: 'forward'
};

/** 冬季模板在图鉴里也用图池照片填满槽位，展示照片嵌入主景的效果 */
function galleryPhotos(id: SceneId, seed: number): (string | null)[] | undefined {
  const count = winterPhotoSlotCount(id);
  if (count <= 0) return undefined;
  if (STATIC_PHOTOS.length === 0) return Array.from({ length: count }, () => null);
  const offset = hashSeed(seed) % STATIC_PHOTOS.length;
  return Array.from(
    { length: count },
    (_, index) => STATIC_PHOTOS[(offset + index) % STATIC_PHOTOS.length]
  );
}

function GalleryCard({
  season,
  id,
  index,
  seed,
  onReplay
}: {
  season: Season;
  id: SceneId;
  index: number;
  seed: number;
  onReplay: () => void;
}) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const scene = useMemo(() => ({ id, seed }), [id, seed]);
  const spec = useMemo(() => buildScene(scene), [scene]);
  const photos = useMemo(
    () => (season === 'winter' ? galleryPhotos(id, seed) : undefined),
    [season, id, seed]
  );

  return (
    <li className="gallery__item">
      <button
        type="button"
        className="gallery__card"
        aria-label={`${spec.label}，点击换一个构图并重播`}
        onClick={onReplay}
      >
        <span className="gallery__frame">
          <SeasonScene
            svgRef={svgRef}
            season={season}
            scene={scene}
            anim={GALLERY_ANIM}
            photos={photos}
          />
        </span>
        <span className="gallery__caption">
          <span className="gallery__no">{pad2(index + 1)}</span>
          <span className="gallery__label">{spec.label}</span>
          <span className="gallery__hint">点击换一个构图</span>
        </span>
      </button>
    </li>
  );
}

/** 四季图鉴：按季节展示每季 8 幅手绘主景，点卡片换构体重播描线 */
export function GalleryPage({ season, active, pageRef }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const today = useMemo(() => dayInfo(), []);
  const currentSeason: Season = season ?? today.season;
  const theme = SEASONS[currentSeason];
  const ids = theme.sceneIds;

  const [runId, setRunId] = useState(0);
  const [bumps, setBumps] = useState<Partial<Record<SceneId, number>>>({});
  useBodyLive(runId);

  // 页面主题跟随所选的季节；页签标题只在活动页写入
  useLayoutEffect(() => {
    const page = rootRef.current?.closest<HTMLElement>('.page') ?? pageRef.current;
    if (page) {
      applySurfaceTheme(page, themeForMonth(today.year, SEASON_MONTH[currentSeason], today));
    }
    if (active) setPageTitle(['四季图鉴', `${theme.name} · ${theme.en}`]);
  }, [active, currentSeason, pageRef, theme.en, theme.name, today]);

  // 切换季节回到页面顶部
  useLayoutEffect(() => {
    rootRef.current?.closest<HTMLElement>('.page')?.scrollTo({ top: 0 });
  }, [currentSeason]);

  const replayCard = useCallback((id: SceneId) => {
    setBumps((prev) => ({ ...prev, [id]: (prev[id] ?? 0) + 1 }));
  }, []);

  return (
    <div className="gallery" ref={rootRef}>
      <ScrollProgress />
      <header className="gallery__head">
        <a className="gallery__back" href="#/">
          ← 回到相册
        </a>
        <h1 tabIndex={-1}>四季图鉴</h1>
        <p className="gallery__sub">一季八幅手绘主景 · 点一幅画，换一个构图重播</p>
        <nav className="gallery__nav" aria-label="相册导航">
          <a href="#/days">月历</a>
          <a href="#/timeline">时光轴</a>
          <a href="#/year">年度</a>
          <a href="#/wish">祝福卡</a>
          <a href="#/upload">整理相册</a>
          <a href="#/about">关于</a>
        </nav>
        <nav className="gallery__tabs" aria-label="选择季节">
          {SEASON_ORDER.map((item) => {
            const activeTab = item === currentSeason;
            return (
              <a
                key={item}
                href={`#/scenes/${item}`}
                className={`gallery__tab${activeTab ? ' is-active' : ''}`}
                aria-current={activeTab ? 'page' : undefined}
              >
                {SEASONS[item].name}
                <small>{SEASONS[item].en}</small>
              </a>
            );
          })}
        </nav>
        <div className="gallery__toolbar">
          <p className="gallery__stat">
            {theme.name} · {theme.en} · {ids.length} 幅主景
            {currentSeason === 'winter' ? ' · 照片已嵌入槽位' : ''}
          </p>
          <button
            type="button"
            className="gallery__replay"
            onClick={() => setRunId((n) => n + 1)}
          >
            重播全部描线
          </button>
        </div>
      </header>

      <ul
        className="gallery__grid"
        key={`${currentSeason}-${runId}`}
        aria-label={`${theme.name}季主景图鉴`}
      >
        {ids.map((id, index) => {
          const bump = bumps[id] ?? 0;
          const seed = hashSeed(
            SEASON_SALT[currentSeason] ^ Math.imul(index + 1, 7919) ^ Math.imul(bump + 1, 104729)
          );
          return (
            <GalleryCard
              key={`${id}-${bump}`}
              season={currentSeason}
              id={id}
              index={index}
              seed={seed}
              onReplay={() => replayCard(id)}
            />
          );
        })}
      </ul>
    </div>
  );
}
