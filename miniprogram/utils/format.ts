const WEEK = ['日', '一', '二', '三', '四', '五', '六'];

export function pad(n: number): string {
  return n < 10 ? '0' + n : String(n);
}

/** Date -> 2026-12-09 */
export function toDateStr(d: Date): string {
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

/** Date -> 09:00 */
export function toTimeStr(d: Date): string {
  return pad(d.getHours()) + ':' + pad(d.getMinutes());
}

/** ISO 字符串 -> 09:00-10:00 */
export function timeRange(startAt: string, endAt: string): string {
  return toTimeStr(new Date(startAt)) + '-' + toTimeStr(new Date(endAt));
}

/** '2026-12-09' -> 12月9日 周三 */
export function dateLabel(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  return (d.getMonth() + 1) + '月' + d.getDate() + '日 周' + WEEK[d.getDay()];
}

export function monthLabel(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  return d.getFullYear() + '年' + (d.getMonth() + 1) + '月';
}

/** ISO -> 2026-12-09 14:30 */
export function formatDateTime(input: any): string {
  const d = new Date(input);
  if (isNaN(d.getTime())) return '';
  return (
    d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
    ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes())
  );
}

/** 生成从今天起 n 天的日期条 */
export function buildDateStrip(n = 14, activeOffset = 0) {
  const list: any[] = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  for (let i = 0; i < n; i++) {
    const d = new Date(today.getTime() + i * 86400000);
    list.push({
      date: toDateStr(d),
      day: d.getDate(),
      week: WEEK[d.getDay()],
      isToday: i === 0,
      active: i === activeOffset,
    });
  }
  return list;
}
