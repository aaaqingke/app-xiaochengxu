import { call } from '../../utils/request';
import { ensureLogin } from '../../utils/auth';

Page({
  data: {
    loading: true,
    loadError: '',
    user: null as any,
    nickname: '微信用户',
    phoneMasked: '',
    remainingHours: 0,
    level: { name: '银卡会员', badgeColor: '#8E9A8B' },
    totalDays: 0,
    totalTimes: 0,
  },

  onShow() {
    this.load();
  },

  load() {
    this.setData({ loading: true, loadError: '' });
    ensureLogin()
      .then(() => call<any>('/user/profile'))
      .then((user: any) => {
        this.setData({
          loading: false,
          user,
          nickname: (user && user.nickname) || '微信用户',
          phoneMasked: (user && user.phoneMasked) || '',
          remainingHours: (user && user.remainingHours) || 0,
          level: (user && user.memberLevel) || this.data.level,
          totalDays: (user && user.totalDays) || 0,
          totalTimes: (user && user.totalTimes) || 0,
        });
      })
      .catch((err: any) => {
        this.setData({ loading: false, loadError: (err && err.message) || '加载失败' });
      });
  },

  onRetry() {
    this.load();
  },

  onLedger() {
    wx.navigateTo({ url: '/pages/hours/ledger' });
  },

  onRules() {
    wx.navigateTo({ url: '/pages/rules/index' });
  },
});
