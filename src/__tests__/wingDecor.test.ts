import { describe, expect, it } from 'vitest';
import { buildWingMotifs, WING_VIEW, wingMotifPath } from '../lib/wingDecor';
import type { WingMotion, WingMotifKind } from '../lib/wingDecor';
import type { Season } from '../types';

const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter'];
const MOTIONS: WingMotion[] = ['sway', 'float', 'twinkle', 'drift'];

describe('buildWingMotifs', () => {
  it('四季左右两侧都有装饰点，坐标落在合法范围', () => {
    SEASONS.forEach((season) => {
      const motifs = buildWingMotifs(season, 20260401);
      const left = motifs.filter((motif) => motif.side === 'left');
      const right = motifs.filter((motif) => motif.side === 'right');
      expect(left.length).toBeGreaterThanOrEqual(8);
      expect(right.length).toBeGreaterThanOrEqual(8);
      motifs.forEach((motif) => {
        expect(motif.x).toBeGreaterThanOrEqual(0);
        expect(motif.x).toBeLessThanOrEqual(WING_VIEW.width);
        expect(motif.y).toBeGreaterThanOrEqual(0);
        expect(motif.y).toBeLessThanOrEqual(WING_VIEW.height);
        expect(motif.size).toBeGreaterThan(0);
        expect(motif.opacity).toBeGreaterThan(0);
        expect(motif.opacity).toBeLessThanOrEqual(1);
        expect(['gold', 'pine']).toContain(motif.tone);
      });
    });
  });

  it('同一天结果稳定，换一天会重新排布', () => {
    SEASONS.forEach((season) => {
      const a = buildWingMotifs(season, 20261225);
      expect(buildWingMotifs(season, 20261225)).toEqual(a);
      expect(buildWingMotifs(season, 20261226)).not.toEqual(a);
    });
  });

  it('每种装饰都能生成非空路径', () => {
    const kinds: WingMotifKind[] = ['blossom', 'leaf', 'snow', 'spark', 'star'];
    kinds.forEach((kind) => {
      expect(wingMotifPath(kind, 20).length).toBeGreaterThan(10);
    });
  });

  it('每个装饰都有合法的持续动效与错峰延迟，星点只做闪烁', () => {
    SEASONS.forEach((season) => {
      const motifs = buildWingMotifs(season, 20261225);
      expect(new Set(motifs.map((motif) => motif.motion)).size).toBeGreaterThan(1);
      motifs.forEach((motif) => {
        expect(MOTIONS).toContain(motif.motion);
        expect(motif.delay).toBeLessThanOrEqual(0);
        expect(motif.delay).toBeGreaterThan(-7.5);
        if (motif.kind === 'spark' || motif.kind === 'star') {
          expect(motif.motion).toBe('twinkle');
        }
      });
    });
  });

  it('动效与延迟同样由日期种子稳定决定', () => {
    SEASONS.forEach((season) => {
      const a = buildWingMotifs(season, 20261225);
      const b = buildWingMotifs(season, 20261225);
      expect(b).toEqual(a);
      const c = buildWingMotifs(season, 20261226);
      expect(c.map((motif) => `${motif.motion}:${motif.delay}`)).not.toEqual(
        a.map((motif) => `${motif.motion}:${motif.delay}`)
      );
    });
  });
});
