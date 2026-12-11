import { mcall } from '../../utils/api';
import { guardMerchant } from '../../utils/guard';

function pad(n: number) {
  return n < 10 ? '0' + n : '' + n;
}

function cstToday() {
  const d = new Date(Date.now() + 8 * 3600 * 1000);
  return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
}

Page({
  data: {
    loading: true,
    date: '',
    today: '',
    list: [] as any[],
    total: 0,
    people: 0,
    page: 1,
    hasMore: false,
    loadingMore: false,
    error: '',
  },

  onShow() {
    guardMerchant();
  },

  onLoad() {
    const today = cstToday();
    this.setData({ date: today, today });
    this.load();
  },

  onPullDownRefresh() {
    this.load();
  },

  load() {
    this.setData({ loading: true, error: '', page: 1, hasMore: false });
    mcall<any>('/admin/bookings', { date: this.data.date, page: 1, size: 20 })
      .then((res: any) => {
        this.setData({
          loading: false,
          list: (res && res.list) || [],
          total: (res && res.total) || 0,
          people: (res && res.people) || 0,
          page: 2,
          hasMore: !!(res && res.hasMore),
        });
        wx.stopPullDownRefresh();
      })
      .catch((err: any) => {
        this.setData({ loading: false, error: (err && err.message) || '加载失败' });
        wx.stopPullDownRefresh();
      });
  },

  onReachBottom() {
    if (!this.data.hasMore || this.data.loadingMore) return;
    const next = this.data.page;
    this.setData({ loadingMore: true });
    mcall<any>('/admin/bookings', { date: this.data.date, page: next, size: 20 })
      .then((res: any) => {
        this.setData({
          loadingMore: false,
          list: this.data.list.concat(res.list || []),
          page: next + 1,
          hasMore: !!(res && res.hasMore),
        });
      })
      .catch(() => this.setData({ loadingMore: false }));
  },

  onDate(e: any) {
    this.setData({ date: e.detail.value });
    this.load();
  },

  onPrevDay() {
    this.shiftDay(-1);
  },

  onNextDay() {
    this.shiftDay(1);
  },

  shiftDay(delta: number) {
    const d = new Date(this.data.date + 'T00:00:00+08:00');
    d.setDate(d.getDate() + delta);
    const next = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    this.setData({ date: next });
    this.load();
  },

  onRetry() {
    this.load();
  },

  onCopyPhone(e: any) {
    const phone = e.currentTarget.dataset.phone;
    if (!phone) return;
    wx.setClipboardData({ data: phone });
  },
});
