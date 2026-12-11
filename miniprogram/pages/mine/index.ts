import { ensureLogin, bindPhone } from '../../utils/auth';
import { call } from '../../utils/request';
import { COPY } from '../../utils/copy';

Page({
  data: {
    loading: true,
    loadError: '',
    user: null as any,
    nickname: '微信用户',
    avatarUrl: '',
    avatarText: 'ST',
    phoneMasked: '',
    phoneAuthorized: false,
    remainingHours: 0,
    memberLevel: { name: '银卡会员', code: 'silver', badgeColor: '#8E9A8B' },
    totalDays: 0,
    totalTimes: 0,
    month: { times: 0, days: 0, duration: 0 },
    grid: [
      { key: 'card', icon: '/assets/icons/card.png', text: '我的会员卡' },
      { key: 'booking', icon: '/assets/icons/record.png', text: '我的预约记录' },
      { key: 'calendar', icon: '/assets/icons/calendar.png', text: '训练日历' },
    ] as any[],
    services: [
      { key: 'ledger', icon: '/assets/icons/receipt.png', text: '课时明细' },
      { key: 'call', icon: '/assets/icons/headset.png', text: '联系门店' },
    ] as any[],
    version: 'v1.4.0',
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 2 });
    }
    this.refreshUser();
  },

  refreshUser() {
    const app: any = getApp();
    this.setData({ loadError: '' });

    ensureLogin()
      .then(() => call<any>('/user/profile'))
      .then((user: any) => {
        app.globalData.user = user;
        this.applyUser(user);
        this.setData({ loading: false });
      })
      .catch((err: any) => {
        this.setData({
          loading: false,
          loadError: (err && err.message) || '加载失败，点击重试',
        });
      });
  },

  applyUser(user: any) {
    if (!user) return;
    const nickname = user.nickname || '微信用户';
    this.setData({
      user,
      nickname,
      avatarUrl: user.avatarUrl || '',
      avatarText: nickname.slice(0, 1).toUpperCase(),
      phoneMasked: user.phoneMasked || '',
      phoneAuthorized: !!user.phoneAuthorized,
      remainingHours: user.remainingHours || 0,
      memberLevel: user.memberLevel || this.data.memberLevel,
      totalDays: user.totalDays || 0,
      totalTimes: user.totalTimes || 0,
      month: user.month || this.data.month,
      profileMeta: this.buildMeta(user),
    });
  },

  buildMeta(user: any) {
    const parts: string[] = [];
    if (user.gender === 1) parts.push('男');
    if (user.gender === 2) parts.push('女');
    if (user.age) parts.push(user.age + ' 岁');
    if (user.monthlyTarget) parts.push('每月 ' + user.monthlyTarget + ' 次');
    if (user.goal) parts.push(user.goal);
    return parts.join(' · ');
  },

  onRetry() {
    this.setData({ loading: true });
    this.refreshUser();
  },

  onGetPhone(e: any) {
    const detail = e.detail || {};
    if (!detail.code) {
      wx.showToast({ title: '需在正式 AppID 下授权手机号', icon: 'none' });
      return;
    }
    wx.showLoading({ title: '授权中', mask: true });
    bindPhone(detail.code)
      .then((data: any) => {
        wx.hideLoading();
        this.setData({ phoneMasked: data.phoneMasked, phoneAuthorized: true });
        this.refreshUser();
        wx.showToast({ title: '授权成功', icon: 'none' });
      })
      .catch((err: any) => {
        wx.hideLoading();
        wx.showToast({ title: (err && err.message) || '授权失败', icon: 'none' });
      });
  },

  onEditProfile() {
    wx.navigateTo({ url: '/pages/profile/index' });
  },

  onHours() {
    wx.navigateTo({ url: '/pages/hours/ledger' });
  },

  onRules() {
    wx.navigateTo({ url: '/pages/rules/index' });
  },

  onGridTap(e: any) {
    const key = e.currentTarget.dataset.key;
    if (key === 'card') {
      wx.navigateTo({ url: '/pages/member-card/index' });
      return;
    }
    if (key === 'booking') {
      wx.navigateTo({ url: '/pages/booking/list' });
      return;
    }
    if (key === 'calendar') {
      wx.navigateTo({ url: '/pages/training/index' });
      return;
    }
  },

  onServiceTap(e: any) {
    const key = e.currentTarget.dataset.key;
    if (key === 'ledger') {
      wx.navigateTo({ url: '/pages/hours/ledger' });
      return;
    }
    if (key === 'call') {
      wx.makePhoneCall({ phoneNumber: COPY.venuePhone });
      return;
    }
  },

  onVersionTap() {
    const now = Date.now();
    const last = (this as any).__lastTap || 0;
    (this as any).__tapCount = ((this as any).__tapCount || 0) + (now - last < 600 ? 1 : 0);
    (this as any).__lastTap = now;
    if ((this as any).__tapCount >= 4) {
      (this as any).__tapCount = 0;
      wx.navigateTo({
        url: '/packageMerchant/pages/home/index',
        fail: () => wx.showToast({ title: '商家端暂不可用', icon: 'none' }),
      });
    }
  },

  onShareAppMessage() {
    return { title: COPY.brand, path: '/pages/home/index' };
  },
});
