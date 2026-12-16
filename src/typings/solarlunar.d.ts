/**
 * solarlunar@3.1 的 package.json exports 缺少 types 条件，
 * moduleResolution: bundler 解析不到顶层 types 字段，这里按实际用到的 API 补一份声明。
 * 上游修好后可直接删掉本文件。
 */
declare module 'solarlunar' {
  export interface SolarLunarResult {
    lYear: number;
    lMonth: number;
    lDay: number;
    isLeap: boolean;
    yearCn: string;
    monthCn: string;
    dayCn: string;
    cYear: number;
    cMonth: number;
    cDay: number;
    gzYear: string;
    gzMonth: string;
    gzDay: string;
    isToday: boolean;
    nWeek: number;
    ncWeek: string;
    isTerm: boolean;
    term: string;
    animal: string;
  }

  interface SolarLunar {
    solar2lunar(year?: number, month?: number, day?: number): SolarLunarResult | -1;
    lunar2solar(
      year: number,
      month: number,
      day: number,
      isLeapMonth?: boolean
    ): SolarLunarResult | -1;
  }

  const solarLunar: SolarLunar;
  export default solarLunar;
}
