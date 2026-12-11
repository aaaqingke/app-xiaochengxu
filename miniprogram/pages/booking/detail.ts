import { call } from '../../utils/request';
import { ensureLogin } from '../../utils/auth';
import { formatDateTime } from '../../utils/format';

Page({
  data: {
    id: '',
    booking: null as any,
    loading: true,
    cancelling: false,
  },

  onLoad(options: any) {
    this.setData({ id: (options && options.id) || '' });
    ensureLogin()
      .then(() => this.load())
      .catch(() => this.setData({ loading: false }));
  },

  load() {
    if (!this.data.id) return;
    call<any>('/bookings/' + this.data.id)
      .then((b: any) => {
        this.setData({
          booking: {
            ...b,
            bookedText: formatDateTime(b.bookedAt),
            cancelledText: b.cancelledAt ? formatDateTime(b.cancelledAt) : '',
          },
          loading: false,
        });
      })
      .catch((err: any) => {
        this.setData({ loading: false });
        wx.showToast({ title: (err && err.message) || '加载失败', icon: 'none' });
      });
  },

  onCancel() {
    const b = this.data.booking;
    if (!b || !b.canCancel || this.data.cancelling) return;

    wx.showModal({
      title: '确认取消预约',
      content:
        '取消后 ' + b.hoursConsumed + ' 次课时将退还至账户；本月取消次数将用尽，之后预约的课程不可再取消。',
      confirmText: '确认取消',
      confirmColor: '#B57B76',
      cancelText: '再想想',
      success: (r: any) => {
        if (r.confirm) this.doCancel();
      },
    });
  },

  doCancel() {
    this.setData({ cancelling: true });
    wx.showLoading({ title: '处理中', mask: true });
    call<any>('/bookings/' + this.data.id + '/cancel', {}, 'POST')
      .then(() => {
        wx.hideLoading();
        this.setData({ cancelling: false });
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

  onRules() {
    wx.navigateTo({ url: '/pages/rules/index' });
  },

  onGoSchedule() {
    wx.switchTab({ url: '/pages/schedule/index' });
  },
});
