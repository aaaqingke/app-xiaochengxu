import { call } from '../../utils/request';
import { ensureLogin } from '../../utils/auth';
import { COPY } from '../../utils/copy';

const DEFAULT_PRODUCTS = [
  { id: 'p_1', name: '一对一试教（1次卡）', price: 680, validity: '60天', hours: 1, coverImage: '/assets/venue-1.jpg' },
  { id: 'p_2', name: '团课月卡（10次卡）', price: 2200, validity: '30天', hours: 10, coverImage: '/assets/venue-2.jpg' },
  { id: 'p_3', name: '1V2 器械小班（5次卡）', price: 1450, validity: '60天', hours: 5, coverImage: '/assets/venue-3.jpg' },
];

const FALLBACK = {
  banners: [
    { id: 'b1', title: COPY.slogan, subtitle: COPY.sloganSub, imageUrl: '/assets/venue-1.jpg', bg: 'linear-gradient(135deg,#C6CEC2 0%,#A9B7A8 100%)' },
    { id: 'b2', title: '1V2 器械小班', subtitle: 'REFORMER · 至多两人', imageUrl: '/assets/venue-2.jpg', bg: 'linear-gradient(135deg,#E0D3C3 0%,#C9A9A6 100%)' },
    { id: 'b3', title: '冬日体态计划', subtitle: '12.01 - 12.31', imageUrl: '/assets/venue-4.jpg', bg: 'linear-gradient(135deg,#D8D3C9 0%,#B7B1A4 100%)' },
  ],
  venue: {
    name: COPY.brand,
    addresses: COPY.addresses,
    address: COPY.venueAddress,
    phone: COPY.venuePhone,
  },
  teachers: [
    { id: 't1', name: 'Cici', initial: 'C', certLine: 'Polestar Pilates 北极星全场馆认证', bg: 'linear-gradient(135deg,#D9D2C6,#B9AE9C)' },
    { id: 't2', name: 'Meiqiao', initial: 'M', certLine: 'Polestar Pilates 北极星全场馆认证', bg: 'linear-gradient(135deg,#CFD6CC,#A8B5A6)' },
    { id: 't3', name: 'Mino', initial: 'M', certLine: 'Polestar Pilates 北极星全场馆认证', bg: 'linear-gradient(135deg,#DCD3D1,#BFA9A6)' },
  ],
  environments: [
    { id: 'e1', bg: 'linear-gradient(135deg,#DCD7CC,#BDB6A8)', caption: '器械区', imageUrl: '/assets/venue-1.jpg' },
    { id: 'e2', bg: 'linear-gradient(135deg,#CBD3C9,#A6B3A4)', caption: '普拉提床区', imageUrl: '/assets/venue-2.jpg' },
    { id: 'e3', bg: 'linear-gradient(135deg,#E2D8CB,#C6B7A5)', caption: '私教区', imageUrl: '/assets/venue-4.jpg' },
  ],
  activities: [
    { id: 'a1', title: '12 月主题课 · 脊柱侧弯改善', dateText: '12.01 - 12.31', tag: '限定', imageUrl: '/assets/venue-3.jpg', bg: 'linear-gradient(135deg,#D5DCCF,#AEBBA9)' },
    { id: 'a2', title: '新客体验 · 1V2 器械入门', dateText: '长期有效', tag: '新课', imageUrl: '/assets/venue-4.jpg', bg: 'linear-gradient(135deg,#E5D9C9,#CDBBA6)' },
  ],
};

Page({
  data: {
    banners: FALLBACK.banners as any[],
    venue: FALLBACK.venue as any,
    teachers: FALLBACK.teachers as any[],
    environments: FALLBACK.environments as any[],
    activities: FALLBACK.activities as any[],
    loading: true,
    products: DEFAULT_PRODUCTS as any[],
    buyVisible: false,
    buyProduct: {} as any,
    managerWechat: 'Maruko614',
    shopClosed: false,
    shopHours: '',
  },

  onLoad() {
    ensureLogin().catch(() => {});
    this.loadHome();
  },

  onHide() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ hidden: false });
    }
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 0 });
    }

    // 商家改完 Banner / 教练后，切回首页自动刷新
    if ((this as any).__shown) {
      this.loadHome();
      return;
    }
    (this as any).__shown = true;
  },

  loadHome() {
    // 数据没变就不重新 setData，避免卡片反复重建导致闪烁
    const applyProducts = (list: any[]) => {
      const next = list && list.length ? list : DEFAULT_PRODUCTS;
      if (JSON.stringify(next) !== JSON.stringify(this.data.products)) {
        this.setData({ products: next });
      }
    };

    call<any>('/products')
      .then((res: any) => applyProducts((res && res.list) || []))
      .catch(() => applyProducts(DEFAULT_PRODUCTS));

    call<any>('/home')
      .then((data: any) => {
        this.setData({
          banners: this.withLocalCover(data.banners && data.banners.length ? data.banners : FALLBACK.banners),
          venue: data.venue || FALLBACK.venue,
          teachers: data.teachers && data.teachers.length ? data.teachers : FALLBACK.teachers,
          environments: data.environments && data.environments.length ? data.environments : FALLBACK.environments,
          activities: data.activities || [],
          shopClosed: !!(data.shopStatus && data.shopStatus.open === false),
          shopHours: (data.shopStatus && data.shopStatus.hours) || '',
          loading: false,
        });
      })
      .catch(() => {
        this.setData({ banners: this.withLocalCover(FALLBACK.banners), loading: false });
      });
  },

  /** 第一张 Banner 没配图时，用本地场馆图兜底，保证首屏不空 */
  withLocalCover(list: any[]) {
    const LOCAL = '/assets/venue-1.jpg';
    return (list || []).map((b: any, i: number) => ({
      ...b,
      imageUrl: b.imageUrl || (i === 0 ? LOCAL : ''),
    }));
  },

  onBannerTap(e: any) {
    const item = this.data.banners[e.currentTarget.dataset.index];
    if (!item || !item.linkType || item.linkType === 'none') return;
    if (item.linkType === 'page' && item.linkValue) {
      wx.navigateTo({ url: item.linkValue, fail: () => wx.showToast({ title: '页面不存在', icon: 'none' }) });
      return;
    }
    if (item.linkType === 'url' && item.linkValue) {
      wx.setClipboardData({
        data: item.linkValue,
        success: () => wx.showToast({ title: '链接已复制，去浏览器打开', icon: 'none' }),
      });
      return;
    }
    if (item.linkType === 'activity') {
      wx.navigateTo({
        url: '/pages/activity/index?id=' + item.linkValue,
        fail: () => wx.showToast({ title: '活动详情即将开放', icon: 'none' }),
      });
    }
  },

  onGroupbuy() {
    wx.navigateTo({ url: '/pages/groupbuy/index' });
  },

  onActivityTap(e: any) {
    const id = e.currentTarget.dataset.id;
    if (!id) return;
    wx.navigateTo({
      url: '/pages/activity/index?id=' + id,
      fail: () => wx.showToast({ title: '活动详情暂不可用', icon: 'none' }),
    });
  },

  onBuyProduct(e: any) {
    const id = e && e.currentTarget && e.currentTarget.dataset.id;
    const p = (this.data.products || []).find((x: any) => x.id === id) || { name: '课程卡', price: 680, validity: '60天' };
    this.setData({ buyVisible: true, buyProduct: p });
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ hidden: true });
    }
  },

  closeBuy() {
    this.setData({ buyVisible: false });
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ hidden: false });
    }
  },

  copyWechat() {
    wx.setClipboardData({ data: this.data.managerWechat });
  },

  noop() {},

  onBookProduct(e: any) {
    const id = e && e.currentTarget && e.currentTarget.dataset.id;
    const p = (this.data.products || []).find((x: any) => x.id === id);
    const name = (p && p.name) || '';
    let type = '';
    if (name.indexOf('团课') >= 0) type = 'group';
    else if (name.indexOf('私教') >= 0 || name.indexOf('一对一') >= 0 || name.indexOf('1V1') >= 0) type = 'private';
    else if (name.indexOf('场地') >= 0) type = 'space';
    const app: any = getApp();
    app.globalData = app.globalData || {};
    app.globalData.scheduleType = type;
    wx.switchTab({ url: '/pages/schedule/index' });
  },

  onGoSchedule() {
    wx.switchTab({ url: '/pages/schedule/index' });
  },

  onTeacherTap(e: any) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({
      url: '/pages/teacher/index?id=' + id,
      fail: () => wx.showToast({ title: '教练主页即将开放', icon: 'none' }),
    });
  },

  onCall() {
    wx.makePhoneCall({ phoneNumber: this.data.venue.phone });
  },

  onMap() {
    wx.openLocation({
      latitude: 31.2235,
      longitude: 121.4372,
      name: this.data.venue.name,
      address: this.data.venue.address,
      scale: 17,
    });
  },

  onGoSchedule() {
    wx.switchTab({ url: '/pages/schedule/index' });
  },

  onShareAppMessage() {
    return { title: COPY.brand, path: '/pages/home/index' };
  },
});
