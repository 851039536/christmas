import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, RefObject } from 'react';
import { SEASONS } from '../config';
import { dayInfo } from '../lib/calendar';
import {
  applySurfaceTheme,
  setPageTitle,
  themeForMonth
} from '../lib/pageTheme';
import { STATIC_PHOTOS } from '../lib/photos';
import { hashSeed, mulberry32 } from '../lib/random';
import { cssVars } from '../lib/styles';
import {
  clampSignature,
  clampWishText,
  formatWishCard,
  nextWishText,
  photoTiltOf,
  randomWishDraft,
  SEASON_ORDER,
  WISH_SIGN_DEFAULT,
  WISH_SIGN_MAX,
  WISH_TEXT_MAX,
  wishSceneSeed
} from '../lib/wishCard';
import type { WishDraft } from '../lib/wishCard';
import { useBodyLive } from '../hooks/useBodyLive';
import type { AnimPreset, SceneId, Season } from '../types';
import { buildScene } from './scenes/templates/registry';
import { SeasonScene } from './SeasonScene';
import { ScrollProgress } from './ScrollProgress';

interface Props {
  active: boolean;
  pageRef: RefObject<HTMLDivElement | null>;
}

const STORAGE_KEY = 'seasonal-card:wish-draft:v1';

const WISH_ANIM: AnimPreset = {
  titleStep: 0.04,
  enter: 'scale',
  stagger: 0.16,
  floatDur: 10,
  floatAmp: 4,
  tilt: 3,
  drawOrder: 'forward'
};

type CopyState = 'idle' | 'ok' | 'fail';

function fallbackDraft(): WishDraft {
  const season = dayInfo().season;
  return {
    season,
    sceneId: SEASONS[season].sceneIds[0],
    photoSrc: STATIC_PHOTOS[0] ?? null,
    text: SEASONS[season].wish[0],
    signature: WISH_SIGN_DEFAULT
  };
}

function loadDraft(): WishDraft {
  const base = fallbackDraft();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const saved = JSON.parse(raw) as Partial<WishDraft>;
    const season: Season =
      typeof saved.season === 'string' && (SEASON_ORDER as readonly string[]).includes(saved.season)
        ? (saved.season as Season)
        : base.season;
    const sceneId: SceneId =
      typeof saved.sceneId === 'string' &&
      (SEASONS[season].sceneIds as readonly string[]).includes(saved.sceneId)
        ? (saved.sceneId as SceneId)
        : SEASONS[season].sceneIds[0];
    const photoSrc =
      typeof saved.photoSrc === 'string' && STATIC_PHOTOS.includes(saved.photoSrc)
        ? saved.photoSrc
        : null;
    const text = clampWishText(typeof saved.text === 'string' ? saved.text : base.text);
    const signature = clampSignature(
      typeof saved.signature === 'string' ? saved.signature : base.signature
    );
    return { season, sceneId, photoSrc, text, signature };
  } catch {
    return base;
  }
}

function copyToClipboard(text: string): Promise<boolean> {
  const fallback = (): boolean => {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    let ok: boolean;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  };

  if (navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(text).then(
      () => true,
      () => fallback()
    );
  }
  return Promise.resolve(fallback());
}

/** 祝福卡制作页：挑季节 / 主景 / 照片、写祝福语与落款，实时预览并可复制分享 */
export function WishPage({ active, pageRef }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const today = useMemo(() => dayInfo(), []);
  const [draft, setDraft] = useState<WishDraft>(() => loadDraft());
  const [runId, setRunId] = useState(0);
  const [copyState, setCopyState] = useState<CopyState>('idle');
  useBodyLive(runId);

  const theme = SEASONS[draft.season];
  const scene = useMemo(
    () => ({ id: draft.sceneId, seed: wishSceneSeed(draft.season, draft.sceneId) }),
    [draft.season, draft.sceneId]
  );

  const sceneLabels = useMemo(() => {
    const map = new Map<SceneId, string>();
    SEASONS[draft.season].sceneIds.forEach((id) => {
      map.set(id, buildScene({ id, seed: wishSceneSeed(draft.season, id) }).label);
    });
    return map;
  }, [draft.season]);

  // 页面纸面跟随今天的季节；页签标题只在活动页写入
  useLayoutEffect(() => {
    const page = rootRef.current?.closest<HTMLElement>('.page') ?? pageRef.current;
    if (page) applySurfaceTheme(page, themeForMonth(today.year, today.month, today));
    if (active) setPageTitle(['祝福卡']);
  }, [active, pageRef, today]);

  // 草稿写入本地存储，下次打开还能接着改
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // 无痕模式或存储被禁用时忽略：本地保存只是锦上添花
    }
  }, [draft]);

  // 复制反馈 1.8 秒后恢复
  useEffect(() => {
    if (copyState === 'idle') return;
    const timer = window.setTimeout(() => setCopyState('idle'), 1800);
    return () => window.clearTimeout(timer);
  }, [copyState]);

  const pickSeason = (season: Season) => {
    if (season === draft.season) return;
    setDraft((prev) => ({
      ...prev,
      season,
      sceneId: SEASONS[season].sceneIds[0],
      text: SEASONS[season].wish[0]
    }));
    setRunId((n) => n + 1);
  };

  const pickScene = (sceneId: SceneId) => {
    if (sceneId === draft.sceneId) return;
    setDraft((prev) => ({ ...prev, sceneId }));
    setRunId((n) => n + 1);
  };

  const pickPhoto = (photoSrc: string | null) => {
    setDraft((prev) => ({ ...prev, photoSrc }));
  };

  const shuffleText = () => {
    setDraft((prev) => ({ ...prev, text: nextWishText(prev.season, prev.text) }));
  };

  const randomize = () => {
    setDraft((prev) =>
      randomWishDraft(prev, STATIC_PHOTOS, mulberry32(hashSeed((Date.now() & 0x7fffffff) >>> 0)))
    );
    setRunId((n) => n + 1);
  };

  const handleText = (event: ChangeEvent<HTMLTextAreaElement>) => {
    const value = clampWishText(event.target.value);
    setDraft((prev) => ({ ...prev, text: value }));
  };

  const handleSign = (event: ChangeEvent<HTMLInputElement>) => {
    const value = clampSignature(event.target.value);
    setDraft((prev) => ({ ...prev, signature: value }));
  };

  const handleCopy = useCallback(() => {
    void copyToClipboard(formatWishCard(draft)).then((ok) => {
      setCopyState(ok ? 'ok' : 'fail');
    });
  }, [draft]);

  return (
    <div className="wishpage" ref={rootRef}>
      <ScrollProgress />
      <header className="wish__head">
        <a className="wish__back" href="#/">
          ← 回到相册
        </a>
        <h1 tabIndex={-1}>祝福卡</h1>
        <p className="wish__sub">挑一幕主景、一张照片，写下一句想说的话</p>
        <nav className="wish__nav" aria-label="相册导航">
          <a href="#/days">月历</a>
          <a href="#/timeline">时光轴</a>
          <a href="#/year">年度</a>
          <a href="#/scenes">图鉴</a>
          <a href="#/about">关于与玩法</a>
        </nav>
      </header>

      <div className="wish__layout">
        <section className="wish__preview" aria-label="祝福卡预览">
          <article className="wish-card" data-season={draft.season}>
            <div className="wish-card__inner">
              <p className="wish-card__label">
                {theme.name} · {theme.en}
              </p>
              <div className="wish-card__scene" key={`${draft.season}-${draft.sceneId}-${runId}`}>
                <SeasonScene
                  svgRef={svgRef}
                  season={draft.season}
                  scene={scene}
                  anim={WISH_ANIM}
                />
              </div>
              <div className="wish-card__copy">
                <p className="wish-card__text">{draft.text || '写下一句祝福…'}</p>
                <p className="wish-card__sign">—— {draft.signature.trim() || WISH_SIGN_DEFAULT}</p>
              </div>
            </div>
            {draft.photoSrc && (
              <figure
                className="wish-card__photo"
                key={draft.photoSrc}
                style={cssVars({ '--photo-rot': `${photoTiltOf(draft.photoSrc)}deg` })}
              >
                <img src={draft.photoSrc} alt="" />
              </figure>
            )}
          </article>
          <div className="wish__actions">
            <button
              type="button"
              className={`wish__btn wish__btn--primary${copyState === 'ok' ? ' is-ok' : ''}`}
              onClick={handleCopy}
            >
              {copyState === 'ok' ? '已复制祝福' : '复制祝福文字'}
            </button>
            <button type="button" className="wish__btn" onClick={randomize}>
              换一套搭配
            </button>
            <span className="wish__status" aria-live="polite">
              {copyState === 'fail' ? '复制失败，请手动选择卡片文字复制' : ''}
            </span>
          </div>
        </section>

        <section className="wish__panel" aria-label="祝福卡设置">
          <div className="wish__group">
            <h2 className="wish__group-title">季节</h2>
            <div className="wish__chips" role="group" aria-label="选择季节">
              {SEASON_ORDER.map((item) => {
                const on = item === draft.season;
                return (
                  <button
                    key={item}
                    type="button"
                    className={`wish__chip wish__chip--season${on ? ' is-active' : ''}`}
                    aria-pressed={on}
                    onClick={() => pickSeason(item)}
                  >
                    {SEASONS[item].name}
                    <small>{SEASONS[item].en}</small>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="wish__group">
            <h2 className="wish__group-title">主景</h2>
            <div className="wish__chips" role="group" aria-label="选择主景模板">
              {theme.sceneIds.map((id, index) => {
                const on = id === draft.sceneId;
                return (
                  <button
                    key={id}
                    type="button"
                    className={`wish__chip wish__chip--scene${on ? ' is-active' : ''}`}
                    aria-pressed={on}
                    onClick={() => pickScene(id)}
                  >
                    <span className="wish__chip-no">{String(index + 1).padStart(2, '0')}</span>
                    {sceneLabels.get(id) ?? id}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="wish__group">
            <h2 className="wish__group-title">配图</h2>
            <div className="wish__photos" role="group" aria-label="选择配图">
              <button
                type="button"
                className={`wish__photo wish__photo--none${draft.photoSrc === null ? ' is-active' : ''}`}
                aria-pressed={draft.photoSrc === null}
                onClick={() => pickPhoto(null)}
              >
                不配图
              </button>
              {STATIC_PHOTOS.map((src) => {
                const on = src === draft.photoSrc;
                return (
                  <button
                    key={src}
                    type="button"
                    className={`wish__photo${on ? ' is-active' : ''}`}
                    aria-pressed={on}
                    aria-label={`选择配图 ${src.split('/').pop() ?? src}`}
                    onClick={() => pickPhoto(src)}
                  >
                    <img src={src} alt="" loading="lazy" />
                  </button>
                );
              })}
            </div>
            {STATIC_PHOTOS.length === 0 && (
              <p className="wish__hint">
                相册里还没有照片，可以先去 <a href="#/upload">整理相册</a> 放一张。
              </p>
            )}
          </div>

          <div className="wish__group">
            <div className="wish__group-head">
              <h2 className="wish__group-title">祝福语</h2>
              <button type="button" className="wish__link-btn" onClick={shuffleText}>
                换一句
              </button>
            </div>
            <textarea
              className="wish__textarea"
              value={draft.text}
              maxLength={WISH_TEXT_MAX}
              rows={3}
              placeholder="写下一句想说的话…"
              aria-label="祝福语"
              onChange={handleText}
            />
            <p className="wish__counter" aria-hidden="true">
              {draft.text.length} / {WISH_TEXT_MAX}
            </p>
          </div>

          <div className="wish__group">
            <h2 className="wish__group-title">落款</h2>
            <input
              className="wish__input"
              type="text"
              value={draft.signature}
              maxLength={WISH_SIGN_MAX}
              placeholder={WISH_SIGN_DEFAULT}
              aria-label="落款署名"
              onChange={handleSign}
            />
          </div>
        </section>
      </div>
    </div>
  );
}
