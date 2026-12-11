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
  noop() {},

  data: {
    loading: true,
    error: '',
    date: '',
    scoped: false,
    list: [] as any[],
    totalPeople: 0,
    sheetVisible: false,
    sheetLoading: false,
    course: null as any,
    students: [] as any[],
  },

  onShow() {
    guardMerchant();
  },

  onLoad() {
    this.setData({ date: cstToday() });
    this.load();
  },

  onPullDownRefresh() {
    this.load();
  },

  load() {
    this.setData({ loading: true, error: '' });
    mcall<any>('/admin/my-courses', { date: this.data.date })
      .then((res: any) => {
        this.setData({
          loading: false,
          list: res.list || [],
          scoped: !!res.scoped,
          totalPeople: res.totalPeople || 0,
        });
        wx.stopPullDownRefresh();
      })
      .catch((err: any) => {
        this.setData({ loading: false, error: (err && err.message) || '加载失败' });
        wx.stopPullDownRefresh();
      });
  },

  onDate(e: any) {
    this.setData({ date: e.detail.value });
    this.load();
  },

  onRetry() {
    this.load();
  },

  openStudents(e: any) {
    const id = e.currentTarget.dataset.id;
    const course = this.data.list.find((c: any) => c.id === id);
    if (!course) return;

    this.setData({ sheetVisible: true, course, sheetLoading: true, students: [] });
    mcall<any>('/admin/courses/' + id + '/students')
      .then((res: any) => this.setData({ students: res.list || [], sheetLoading: false }))
      .catch((err: any) => {
        this.setData({ sheetLoading: false });
        wx.showModal({ title: '加载失败', content: (err && err.message) || '未知错误', showCancel: false });
      });
  },

  closeStudents() {
    this.setData({ sheetVisible: false, students: [], course: null });
  },

  onCall(e: any) {
    const phone = e.currentTarget.dataset.phone;
    if (!phone) {
      wx.showToast({ title: '该会员未授权手机号', icon: 'none' });
      return;
    }
    wx.makePhoneCall({ phoneNumber: phone, fail: () => {} });
  },

  onCopy(e: any) {
    const phone = e.currentTarget.dataset.phone;
    if (!phone) return;
    wx.setClipboardData({ data: phone });
  },
});
