import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import type { RefObject } from 'react';
import { SEASONS } from '../config';
import { dayInfo } from '../lib/calendar';
import { applySurfaceTheme, setPageTitle, themeForMonth } from '../lib/pageTheme';
import { STATIC_PHOTOS } from '../lib/photos';
import { cssVars } from '../lib/styles';
import { SEASON_ORDER } from '../lib/wishCard';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { ScrollProgress } from './ScrollProgress';

interface Props {
  active: boolean;
  pageRef: RefObject<HTMLDivElement | null>;
}

const GUIDE_ITEMS: ReadonlyArray<{
  title: string;
  tag: string;
  points: string[];
}> = [
  {
    title: '冬季圣诞故事',
    tag: '#/ 与 #/day/…',
    points: [
      '八幕依次演绎：点亮、相伴、团圆、归处、炉火、赠礼、灯火、守夜，每天八个冬季模板全部出场。',
      '每幕约 3 秒自动推进，一轮约 24 秒；圆点下方的细线与桌面左栏当前图标外圈同步显示倒计时，可点箭头、圆点、左栏图标，或用键盘 ← / →、触摸左右滑动。',
      '末幕按钮变成「再看一遍」，会把一轮八幕播完并换一批照片；右下角「重播」从第一幕重新开始。',
      '照片直接嵌在圣诞树、雪人、花环、小屋、壁炉、雪橇、小镇与提灯里，没有照片时回落为手绘装饰。'
    ]
  },
  {
    title: '时光轴',
    tag: '#/timeline',
    points: [
      '所有照片按年月倒序铺开，顶部可按全部 / 春 / 夏 / 秋 / 冬筛选，卡片进入视口后逐张显现。',
      '点击任意照片打开灯箱：← / → 或左右滑动翻页，Esc 或点遮罩关闭，底部「打开这一天」进入单日贺卡。',
      '没有可识别拍摄日期的照片收在「未定日期」组，选季节筛选时自动隐藏。'
    ]
  },
  {
    title: '四季图鉴',
    tag: '#/scenes[/季节]',
    points: [
      '春 / 夏 / 秋 / 冬四个标签原地切换，不触发换页纸幕，页面纸色与主题色跟着季节变化。',
      '点任意一张卡片会换一个构图并重播该卡的描线与装饰，顶部「重播全部描线」重播整页。',
      '冬季卡片直接用图库照片填入场景槽位，能提前看到照片嵌入主景的效果。'
    ]
  },
  {
    title: '年度概览与月历',
    tag: '#/year · #/days · #/day/…',
    points: [
      '年度概览用十二个月热度圆点与季节分布条看全年，点月份进入当月月历，前后年份原地切换。',
      '月历格子里有实拍缩略图与节日小字；点日期进入单日贺卡，底部「前一天 / 后一天」只在有实拍照片的日期之间跳。',
      '单日页可以固定某一天分享；当天没有实拍时会显示贴心的空态与相邻日期入口。'
    ]
  }
];

const SHORTCUTS: ReadonlyArray<{ keys: string[]; label: string; desc: string }> = [
  { keys: ['←', '→'], label: '冬季故事', desc: '上一幕 / 下一幕；末幕按 → 进入下一轮' },
  { keys: ['←', '→'], label: '时光轴灯箱', desc: '上一张 / 下一张照片（循环）' },
  { keys: ['Esc'], label: '时光轴灯箱', desc: '关闭大图并把焦点还给原来的卡片' },
  { keys: ['Tab'], label: '时光轴灯箱', desc: '在关闭、上一张、下一张与打开这天之间循环' }
];

const PAGE_MAP: ReadonlyArray<{ href: string; name: string; desc: string }> = [
  { href: '#/', name: '今日贺卡', desc: '春 / 夏 / 秋单页，冬季八幕圣诞故事' },
  { href: '#/wish', name: '祝福卡', desc: '挑主景、配图，写一句祝福并复制分享' },
  { href: '#/days', name: '月历', desc: '按月看每天是否有照片与节日' },
  { href: '#/timeline', name: '时光轴', desc: '全部照片按年月铺开并支持灯箱' },
  { href: '#/year', name: '年度概览', desc: '十二个月热度卡与季节分布' },
  { href: '#/scenes', name: '四季图鉴', desc: '每季八幅手绘主景，点卡片换构体重播' },
  { href: '#/upload', name: '整理相册', desc: '开发模式下直接上传、删除照片' },
  { href: '#/about', name: '关于与玩法', desc: '你正在看的这一页' }
];

/** 关于与玩法：四季说明、玩法指南、快捷键、照片与无障碍说明、页面地图 */
export function AboutPage({ active, pageRef }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const today = useMemo(() => dayInfo(), []);
  const prefersReduced = useReducedMotion();
  const sceneCount = useMemo(
    () => SEASON_ORDER.reduce((sum, season) => sum + SEASONS[season].sceneIds.length, 0),
    []
  );

  useLayoutEffect(() => {
    const page = rootRef.current?.closest<HTMLElement>('.page') ?? pageRef.current;
    if (page) applySurfaceTheme(page, themeForMonth(today.year, today.month, today));
    if (active) setPageTitle(['关于与玩法']);
  }, [active, pageRef, today]);

  // 滚动显现：与时光轴一致的 IntersectionObserver 做法
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const items = root.querySelectorAll<HTMLElement>('[data-reveal]');
    if (prefersReduced || typeof IntersectionObserver === 'undefined') {
      items.forEach((item) => item.classList.add('is-visible'));
      return;
    }
    const scroller = root.closest<HTMLElement>('.page');
    const observer = new IntersectionObserver(
      (records) => {
        records.forEach((record) => {
          if (!record.isIntersecting) return;
          record.target.classList.add('is-visible');
          observer.unobserve(record.target);
        });
      },
      { root: scroller, rootMargin: '0px 0px -6% 0px', threshold: 0.05 }
    );
    items.forEach((item) => {
      item.classList.remove('is-visible');
      observer.observe(item);
    });
    return () => observer.disconnect();
  }, [prefersReduced]);

  return (
    <div className="about" ref={rootRef}>
      <ScrollProgress />
      <header className="about__head">
        <a className="about__back" href="#/">
          ← 回到相册
        </a>
        <h1 tabIndex={-1}>关于与玩法</h1>
        <p className="about__sub">四季成长相册 · 一张可以长期运行的手作日历</p>
        <nav className="about__nav" aria-label="相册导航">
          <a href="#/wish">祝福卡</a>
          <a href="#/timeline">时光轴</a>
          <a href="#/year">年度</a>
          <a href="#/scenes">图鉴</a>
          <a href="#/days">月历</a>
          <a href="#/upload">整理相册</a>
        </nav>
      </header>

      <section className="about__intro" data-reveal>
        <p className="about__lead">
          这不是一张只看一眼的贺卡：日期决定季节、主景变体、照片与背景配方，同一天固定、次日自动换新。
          你放进相册的每张照片，都会在当天、月历、时光轴、年度概览、四季图鉴与冬季故事里重新出现。
        </p>
        <dl className="about__stats">
          <div className="about__stat">
            <dt>相册照片</dt>
            <dd>{STATIC_PHOTOS.length}</dd>
          </div>
          <div className="about__stat">
            <dt>手绘主景</dt>
            <dd>{sceneCount}</dd>
          </div>
          <div className="about__stat">
            <dt>冬季故事</dt>
            <dd>{SEASONS.winter.sceneIds.length} 幕</dd>
          </div>
          <div className="about__stat">
            <dt>页面入口</dt>
            <dd>{PAGE_MAP.length}</dd>
          </div>
        </dl>
      </section>

      <section className="about__section" aria-labelledby="about-seasons-title">
        <header className="about__section-head">
          <span className="about__eyebrow">01</span>
          <h2 id="about-seasons-title">四季与节日</h2>
        </header>
        <div className="about__seasons">
          {SEASON_ORDER.map((season, index) => {
            const theme = SEASONS[season];
            return (
              <a
                key={season}
                className="about__season"
                href={`#/scenes/${season}`}
                data-reveal
                style={cssVars({
                  '--season-accent': theme.canvas.accent,
                  '--reveal-delay': `${index * 60}ms`
                })}
              >
                <span className="about__season-mark">{theme.name}</span>
                <span className="about__season-body">
                  <strong>
                    {theme.title} · {theme.sub}
                  </strong>
                  <span className="about__season-en">{theme.en}</span>
                  <span className="about__season-wish">{theme.wish[0]}</span>
                </span>
              </a>
            );
          })}
        </div>
        <p className="about__note">
          公历节日（元旦、情人节、万圣夜、平安夜、圣诞、跨年）与农历节日（春节、元宵、端午、七夕、中秋等）
          会点亮页眉徽标、祝词与背景点缀；冬季八幕里平安夜与圣诞日还有专属的开场与收尾旁白。
        </p>
      </section>

      <section className="about__section" aria-labelledby="about-guide-title">
        <header className="about__section-head">
          <span className="about__eyebrow">02</span>
          <h2 id="about-guide-title">玩法指南</h2>
        </header>
        <div className="about__guides">
          {GUIDE_ITEMS.map((item, index) => (
            <article
              key={item.title}
              className="about__guide"
              data-reveal
              style={cssVars({ '--reveal-delay': `${index * 55}ms` })}
            >
              <header className="about__guide-head">
                <h3>{item.title}</h3>
                <code>{item.tag}</code>
              </header>
              <ul>
                {item.points.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>

      <section className="about__section" aria-labelledby="about-keys-title">
        <header className="about__section-head">
          <span className="about__eyebrow">03</span>
          <h2 id="about-keys-title">快捷键</h2>
        </header>
        <ul className="about__keys">
          {SHORTCUTS.map((item) => (
            <li key={`${item.label}-${item.keys.join('')}-${item.desc}`} className="about__key-row">
              <span className="about__keycaps">
                {item.keys.map((key) => (
                  <kbd key={key}>{key}</kbd>
                ))}
              </span>
              <span className="about__key-label">{item.label}</span>
              <span className="about__key-desc">{item.desc}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="about__section" aria-labelledby="about-photos-title">
        <header className="about__section-head">
          <span className="about__eyebrow">04</span>
          <h2 id="about-photos-title">照片与自定义</h2>
        </header>
        <ol className="about__steps">
          <li data-reveal>
            <strong>加照片</strong>
            <p>
              开发模式打开 <a href="#/upload">整理相册</a> 直接上传，会写入{' '}
              <code>public/photos/</code> 并自动更新清单；静态部署后上传页只读，需要把图片放进目录再重新构建。
            </p>
          </li>
          <li data-reveal>
            <strong>归入某一天</strong>
            <p>
              优先读 EXIF 拍摄时间，其次识别文件名里的日期（如 <code>2026-12-25-xmas.png</code>）；
              都没有时归到上传当天并进入时光轴「未定日期」组。
            </p>
          </li>
          <li data-reveal>
            <strong>改文案与样式</strong>
            <p>
              四季标题、祝词、配色与主景候选在 <code>src/config.ts</code>；故事旁白在{' '}
              <code>src/lib/winterStory.ts</code>；插画路径在各季 <code>scenes/templates</code>。
            </p>
          </li>
          <li data-reveal>
            <strong>部署</strong>
            <p>
              没有后端与数据库：<code>npm run build</code> 产出纯静态 <code>dist/</code>，
              所有页面只用 hash 路由，放在任意子路径都能直接打开与分享。
            </p>
          </li>
        </ol>
      </section>

      <section className="about__section" aria-labelledby="about-a11y-title">
        <header className="about__section-head">
          <span className="about__eyebrow">05</span>
          <h2 id="about-a11y-title">无障碍与减少动效</h2>
        </header>
        <div className="about__a11y" data-reveal>
          <p>
            所有页面都能用键盘完成浏览：焦点有明显的金色描边，灯箱会锁定滚动并把焦点留在弹层内，
            关闭后把焦点还给触发它的卡片；故事翻幕、灯箱翻页与相册切换都会通过读屏区域播报当前状态。
          </p>
          <p>
            开启系统「减少动态效果」后：故事不再自动翻页，主景直接呈现终态，滚动显现、卡片悬停、
            灯箱与页面切换动画都会关闭，滚动进度条与内容仍然可用。
          </p>
        </div>
      </section>

      <section className="about__section" aria-labelledby="about-map-title">
        <header className="about__section-head">
          <span className="about__eyebrow">06</span>
          <h2 id="about-map-title">页面地图</h2>
        </header>
        <div className="about__map">
          {PAGE_MAP.map((item, index) => (
            <a
              key={item.href}
              className="about__map-card"
              href={item.href}
              data-reveal
              style={cssVars({ '--reveal-delay': `${(index % 4) * 50}ms` })}
            >
              <code>{item.href}</code>
              <strong>{item.name}</strong>
              <span>{item.desc}</span>
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
