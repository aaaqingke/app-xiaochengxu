import { call } from '../../utils/request';
import { ensureLogin } from '../../utils/auth';

const WEEK = ['日', '一', '二', '三', '四', '五', '六'];

function pad(n: number) {
  return n < 10 ? '0' + n : '' + n;
}

/** 服务端时间是 UTC，统一转成北京时间再取日期 */
function cstDate(iso: any) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const cst = new Date(d.getTime() + 8 * 3600 * 1000);
  return cst.getUTCFullYear() + '-' + pad(cst.getUTCMonth() + 1) + '-' + pad(cst.getUTCDate());
}

Page({
  data: {
    loading: true,
    loadError: '',
    week: WEEK,
    year: 0,
    month: 0,
    monthLabel: '',
    cells: [] as any[],
    selectedDate: '',
    dayItems: [] as any[],
    dayLabel: '',
    total: 0,
  },

  map: {} as Record<string, any[]>,

  onLoad() {
    const now = new Date();
    this.setData({ year: now.getFullYear(), month: now.getMonth() });
    this.load();
  },

  load() {
    this.setData({ loading: true, loadError: '' });
    ensureLogin()
      .then(() => call<any>('/bookings', {}))
      .then((res: any) => {
        const list = (res && res.list) || [];
        const map: Record<string, any[]> = {};
        list.forEach((b: any) => {
          const key = cstDate(b.startAt);
          if (!key) return;
          if (!map[key]) map[key] = [];
          map[key].push(b);
        });
        this.map = map;
        this.setData({ loading: false, total: list.length });
        this.buildMonth(this.data.year, this.data.month);
      })
      .catch((err: any) => {
        this.setData({ loading: false, loadError: (err && err.message) || '加载失败' });
      });
  },

  buildMonth(year: number, month: number) {
    const first = new Date(year, month, 1);
    const lead = first.getDay();
    const days = new Date(year, month + 1, 0).getDate();
    const cells: any[] = [];

    for (let i = 0; i < lead; i++) cells.push({ empty: true, id: 'e' + i });

    let monthCount = 0;
    for (let d = 1; d <= days; d++) {
      const date = year + '-' + pad(month + 1) + '-' + pad(d);
      const items = this.map[date] || [];
      if (items.length) monthCount += items.length;
      cells.push({ empty: false, id: date, day: d, date, count: items.length });
    }

    const label = year + ' 年 ' + (month + 1) + ' 月';
    this.setData({
      year,
      month,
      monthLabel: label,
      cells,
      selectedDate: '',
      dayItems: [],
      dayLabel: monthCount ? '本月共 ' + monthCount + ' 次记录' : '本月还没有训练记录',
    });
  },

  onPrev() {
    let { year, month } = this.data;
    month -= 1;
    if (month < 0) { month = 11; year -= 1; }
    this.buildMonth(year, month);
  },

  onNext() {
    let { year, month } = this.data;
    month += 1;
    if (month > 11) { month = 0; year += 1; }
    this.buildMonth(year, month);
  },

  onDayTap(e: any) {
    const date = e.currentTarget.dataset.date;
    if (!date) return;
    const items = this.map[date] || [];
    const parts = date.split('-');
    this.setData({
      selectedDate: date,
      dayItems: items,
      dayLabel: items.length
        ? parts[1] + ' 月 ' + parts[2] + ' 日 · ' + items.length + ' 次'
        : parts[1] + ' 月 ' + parts[2] + ' 日 · 没有记录',
    });
  },

  onItem(e: any) {
    const id = e.currentTarget.dataset.id;
    if (id) wx.navigateTo({ url: '/pages/booking/detail?id=' + id });
  },

  onRetry() {
    this.load();
  },
});
