import { calendarHrefForDay } from '../hooks/useHashRoute';

/** 固定单日没有当天实拍时的空状态：卡片单页与冬季故事页共用 */
export function EmptyDay({ dayKey }: { dayKey: string }) {
  return (
    <main className="stage stage--empty">
      <div className="empty">
        <p className="empty__title">这一天还没有照片</p>
        <p className="empty__hint">看看最近的日子，或为今天添一张照片。</p>
        <div className="empty__actions">
          <a href={calendarHrefForDay(dayKey)}>回到这个月的日历</a>
          <a href="#/upload">整理相册</a>
        </div>
      </div>
    </main>
  );
}
