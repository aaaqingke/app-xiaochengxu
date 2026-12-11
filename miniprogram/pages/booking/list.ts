import { call } from '../../utils/request';
import { ensureLogin } from '../../utils/auth';

const TABS = [
  { key: 'upcoming', label: '待上课' },
  { key: 'completed', label: '已完成' },
  { key: 'cancelled', label: '已取消' },
];

Page({
  data: {
    tabs: TABS,
    active: 'upcoming',
    list: [] as any[],
    loading: true,
    quota: { used: 0, limit: 1, remaining: 1 },
    cancelling: false,
  },

  onLoad(options: any) {
    if (options && options.status) this.setData({ active: options.status });
    ensureLogin().catch(() => {});
  },

  onShow() {
    this.load();
  },

  onTab(e: any) {
    const key = e.currentTarget.dataset.key;
    if (key === this.data.active) return;
    this.setData({ active: key });
    this.load();
  },

  load() {
    this.setData({ loading: true });
    call<any>('/bookings', { status: this.data.active })
      .then((res: any) => {
        this.setData({
          list: (res && res.list) || [],
          quota: (res && res.quota) || this.data.quota,
          loading: false,
        });
      })
      .catch(() => {
        this.setData({ list: [], loading: false });
      });
  },

  onItemTap(e: any) {
    const id = e.currentTarget.dataset.id;
    if (!id) return;
    wx.navigateTo({ url: '/pages/booking/detail?id=' + id });
  },

  onCancel(e: any) {
    const id = e.currentTarget.dataset.id;
    const item = this.data.list.find((b: any) => b.id === id);
    if (!item || !item.canCancel || this.data.cancelling) return;

    wx.showModal({
      title: '确认取消预约',
      content:
        '取消后 ' + item.hoursConsumed + ' 次课时将退还至账户；本月取消次数将用尽，之后预约的课程不可再取消。',
      confirmText: '确认取消',
      confirmColor: '#B57B76',
      cancelText: '再想想',
      success: (r: any) => {
        if (r.confirm) this.doCancel(id);
      },
    });
  },

  doCancel(id: string) {
    this.setData({ cancelling: true });
    wx.showLoading({ title: '处理中', mask: true });
    call<any>('/bookings/' + id + '/cancel', {}, 'POST')
      .then((res: any) => {
        wx.hideLoading();
        this.setData({
          cancelling: false,
          quota: res.quota || this.data.quota,
        });
        wx.showToast({ title: '已取消，课时已退还', icon: 'none' });
        this.load();
      })
      .catch((err: any) => {
        wx.hideLoading();
        this.setData({ cancelling: false });
        wx.showToast({ title: (err && err.message) || '取消失败', icon: 'none' });
        this.load();
      });
  },

  onGoSchedule() {
    wx.switchTab({ url: '/pages/schedule/index' });
  },
});
