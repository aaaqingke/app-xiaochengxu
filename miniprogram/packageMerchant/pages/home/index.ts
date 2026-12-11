import { mcall, getToken, setToken, clearToken, go } from '../../utils/api';
import { guardMerchant } from '../../utils/guard';

const FUNCS = [
  { key: 'members', title: '会员与课时', sub: '查余额 · 加课时', icon: '/assets/tabbar-m/group-on.png', perm: 'members' },
  { key: 'courses', title: '课表与排课', sub: '新建 · 发布 · 取消', icon: '/assets/tabbar-m/calendar-on.png', perm: 'course' },
  { key: 'bookings', title: '预约名单', sub: '到店 · 联系方式', icon: '/assets/tabbar-m/list-on.png', perm: 'members' },
  { key: 'activities', title: '活动与 Banner', sub: '首页内容维护', icon: '/assets/tabbar-m/ticket-on.png', perm: 'activity' },
  { key: 'teachers', title: '教练团队', sub: '资料 · 新增 · 删除', icon: '/assets/tabbar-m/user-on.png', perm: 'teacher' },
  { key: 'shop', title: '门店资料', sub: '地址 · 电话 · 环境图', icon: '/assets/tabbar-m/store-on.png', perm: 'shop' },
];

const ROLE_PERMS: Record<number, string[]> = {
  1: ['members', 'hours', 'course', 'activity', 'teacher', 'shop'],
  2: ['members', 'hours', 'course'],
  3: ['members', 'hours'],
};

Page({
  noop() {},

  data: {
    account: '',
    password: '',
    loading: false,
    admin: null as any,
    permissions: [] as string[],
    adminInitial: '店',
    statusBarHeight: 20,
    shopOpen: true,
    checkinVisible: false,
    phoneTail: '',
    candidates: [] as any[],
    checking: false,
    canHours: false,
    canCourse: false,
    canActivity: false,
    functions: FUNCS.map((f) => ({ ...f, on: false })) as any[],
    overview: {
      storeName: 'ST Alive 普拉提工作室',
      roleName: '店长',
      date: '',
      courseCount: 0,
      pendingBookings: 0,
      hourChanges: 0,
      activeSlots: 0,
    },
  },

  onBack() {
    const pages = getCurrentPages();
    if (pages.length > 1) {
      wx.navigateBack({ delta: 1 });
      return;
    }
    wx.switchTab({
      url: '/pages/home/index',
      fail: () => wx.reLaunch({ url: '/pages/home/index' }),
    });
  },

  onLoad() {
    let info: any = {};
    try {
      info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
    } catch (e) {}
    this.setData({ statusBarHeight: info.statusBarHeight || 20 });
  },

  onShow() {
    guardMerchant(true);
    if (!getToken()) return;
    this.loadMe();
  },

  loadMe() {
    mcall<any>('/admin/me')
      .then((res: any) => {
        this.applyPermissions(res.admin, res.permissions || []);
        this.loadOverview();
      })
      .catch(() => {
        clearToken();
        this.setData({ admin: null });
      });
  },

  loadOverview() {
    mcall<any>('/admin/overview')
      .then((res: any) => {
        this.setData({ shopOpen: res.shopOpen !== false });
        this.animateStats(res);
      })
      .catch(() => {});
  },

  /** 数字滚动，让数据出现有节奏 */
  animateStats(next: any) {
    const keys = ['courseCount', 'pendingBookings', 'hourChanges', 'activeSlots'];
    const from = keys.map((k) => this.data.overview[k] || 0);
    const to = keys.map((k) => next[k] || 0);
    const steps = 16;
    let step = 0;

    if (this.__timer) clearInterval(this.__timer);
    this.__timer = setInterval(() => {
      step += 1;
      const ratio = step / steps;
      const ov: any = { ...this.data.overview };
      keys.forEach((k, i) => {
        ov[k] = Math.round(from[i] + (to[i] - from[i]) * ratio);
      });
      this.setData({ overview: ov });
      if (step >= steps) {
        clearInterval(this.__timer);
        this.__timer = null;
        this.setData({ overview: next });
      }
    }, 26);
  },

  onPullDownRefresh() {
    if (!this.data.admin) {
      wx.stopPullDownRefresh();
      return;
    }
    this.loadOverview();
    setTimeout(() => wx.stopPullDownRefresh(), 700);
  },

  onRefresh() {
    if (!this.data.admin) return;
    this.loadOverview();
    wx.showToast({ title: '已刷新', icon: 'none' });
  },

  onSelfCheck() {
    wx.showLoading({ title: '检测中', mask: true });
    wx.cloud.callFunction({ name: 'api', data: { path: '/config/public', method: 'GET', data: {} } })
      .then((res: any) => {
        wx.hideLoading();
        const r = (res && res.result) || {};
        wx.showModal({
          title: '云函数正常',
          content: 'api 调用成功，返回 code=' + r.code + '\n说明登录失败另有原因（账号/密码或数据库）。',
          showCancel: false,
        });
      })
      .catch((err: any) => {
        wx.hideLoading();
        const msg = (err && err.errMsg) || '';
        if (msg.indexOf('-601034') >= 0 || msg.indexOf('没有权限') >= 0) {
          wx.showModal({
            title: '还没开通云开发',
            content:
              '这个 AppID 目前没有云开发环境。\n\n解决：\n1. 开发者工具顶部点「云开发」→ 开通\n2. 把环境 ID 填到 miniprogram/config.ts 的 cloudEnv\n3. 重新编译\n\n测试号不支持云开发。',
            showCancel: false,
          });
          return;
        }
        wx.showModal({
          title: '云函数调用失败',
          content:
            (msg || '未知错误') +
            '\n\n请检查：\n1. cloudfunctions/api 是否用「上传并部署：云端安装依赖」\n2. 当前云环境是否与部署环境一致\n3. 云开发控制台 → 云函数 → api → 日志',
          showCancel: false,
        });
      });
  },

  onAccount(e: any) {
    this.setData({ account: e.detail.value });
  },
  onPassword(e: any) {
    this.setData({ password: e.detail.value });
  },

  onLogin() {
    const { account, password } = this.data;
    if (!account || !password) {
      wx.showToast({ title: '请输入账号和密码', icon: 'none' });
      return;
    }
    this.setData({ loading: true });
    mcall<any>('/admin/login', { account, password }, 'POST')
      .then((res: any) => {
        setToken(res.token);
        this.applyPermissions(res.admin, res.permissions || []);
        this.setData({ password: '', loading: false });
        this.loadOverview();
      })
      .catch((err: any) => {
        this.setData({ loading: false });
        if (err && err.code === 601034) {
          wx.showModal({
            title: '还没开通云开发',
            content:
              '这个 AppID 目前没有云开发环境，所有云函数都会调用失败。\n\n解决：\n1. 开发者工具顶部点「云开发」→ 开通\n2. 把环境 ID 填到 miniprogram/config.ts 的 cloudEnv\n3. 重新编译\n\n注意：测试号不支持云开发，必须用正式 AppID。',
            showCancel: false,
            confirmText: '知道了',
          });
          return;
        }
        if (err && err.code === 5001) {
          wx.showModal({
            title: '云函数调用失败',
            content:
              (err.message || '') +
              '\n\n常见原因：\n1. api 未部署，或部署时选了「上传」而不是「上传并部署：云端安装依赖」\n2. 云环境 ID 不一致\n3. api 代码报错（云开发控制台 → 云函数 → api → 日志）',
            showCancel: false,
            confirmText: '知道了',
          });
          return;
        }
        wx.showToast({ title: (err && err.message) || '登录失败', icon: 'none' });
      });
  },

  applyPermissions(admin: any, permissions: string[]) {
    // 后端未返回 permissions 时（旧版本 api），按角色兜底
    const perms = permissions && permissions.length ? permissions : ROLE_PERMS[admin.role] || ROLE_PERMS[3];
    this.setData({
      admin,
      adminInitial: (admin && admin.name ? admin.name : '店').slice(0, 1),
      permissions: perms,
      canHours: perms.indexOf('hours') >= 0,
      canCourse: perms.indexOf('course') >= 0,
      canActivity: perms.indexOf('activity') >= 0,
      functions: FUNCS.map((f) => ({ ...f, on: perms.indexOf(f.perm) >= 0 })),
    });
  },

  can(perm: string) {
    return this.data.permissions.indexOf(perm) >= 0;
  },

  onFuncTap(e: any) {
    const key = e.currentTarget.dataset.key;
    const map: Record<string, string> = {
      members: '/packageMerchant/pages/members/index',
      courses: '/packageMerchant/pages/courses/index',
      bookings: '/packageMerchant/pages/bookings/index',
      activities: '/packageMerchant/pages/activities/index',
      teachers: '/packageMerchant/pages/teachers/index',
      shop: '/packageMerchant/pages/shop/index',
    };
    const url = map[key];
    if (!url) return;
    wx.navigateTo({ url, fail: () => wx.showToast({ title: '页面打开失败', icon: 'none' }) });
  },

  goAddCourse() {
    wx.navigateTo({ url: '/packageMerchant/pages/courses/index?add=1' });
  },

  goBookings() {
    wx.navigateTo({ url: '/packageMerchant/pages/bookings/index' });
  },

  goCourses() {
    wx.navigateTo({ url: '/packageMerchant/pages/courses/index' });
  },

  goTeachers() {
    wx.navigateTo({ url: '/packageMerchant/pages/teachers/index' });
  },

  goProducts() {
    wx.navigateTo({ url: '/packageMerchant/pages/products/index' });
  },

  goActivities() {
    wx.navigateTo({ url: '/packageMerchant/pages/activities/index' });
  },

  goShop() {
    wx.navigateTo({ url: '/packageMerchant/pages/shop/index' });
  },

  openCheckin() {
    this.setData({ checkinVisible: true, phoneTail: '', candidates: [] });
  },

  closeCheckin() {
    this.setData({ checkinVisible: false, candidates: [], phoneTail: '' });
  },

  onTailInput(e: any) {
    this.setData({ phoneTail: String(e.detail.value || '').replace(/\D/g, '').slice(0, 4) });
  },

  onCheckin() {
    const tail = this.data.phoneTail;
    if (tail.length !== 4) {
      wx.showToast({ title: '请输入手机号后四位', icon: 'none' });
      return;
    }
    this.doCheckin({ phoneTail: tail });
  },

  onPickCandidate(e: any) {
    const bookingId = e.currentTarget.dataset.id;
    this.doCheckin({ bookingId });
  },

  doCheckin(payload: any) {
    if (this.data.checking) return;
    this.setData({ checking: true });
    mcall<any>('/admin/checkin', payload, 'POST')
      .then((res: any) => {
        this.setData({ checking: false });
        if (res.done) {
          wx.showModal({
            title: '核销成功',
            content: '已标记到课，确认后完成。',
            showCancel: false,
            success: () => {
              this.closeCheckin();
              this.loadOverview();
            },
          });
        } else {
          this.setData({ candidates: res.list || [] });
        }
      })
      .catch((err: any) => {
        this.setData({ checking: false });
        wx.showModal({ title: '核销失败', content: (err && err.message) || '未知错误', showCancel: false });
      });
  },

  onToggleOpen(e: any) {
    const open = !!e.detail.value;
    wx.showModal({
      title: open ? '恢复营业' : '暂停营业',
      content: open
        ? '恢复后会员可以正常预约课程。'
        : '暂停后会员将无法预约任何课程，已有预约不受影响。确认暂停？',
      confirmText: open ? '恢复' : '暂停营业',
      confirmColor: open ? '#5F735F' : '#B85C57',
      success: (r: any) => {
        if (r.confirm) this.applyOpen(open);
        else this.setData({ shopOpen: !open });
      },
    });
  },

  applyOpen(open: boolean) {
    mcall<any>('/admin/shop-status', { open, hours: this.data.overview.shopHours }, 'PUT')
      .then(() => {
        this.setData({ shopOpen: open });
        wx.showToast({ title: open ? '已恢复营业' : '已暂停营业', icon: 'none' });
      })
      .catch((err: any) => {
        this.setData({ shopOpen: !open });
        wx.showModal({ title: '设置失败', content: (err && err.message) || '未知错误', showCancel: false });
      });
  },

  onStatTap(e: any) {
    const url = e.currentTarget.dataset.url;
    if (!url) return;

    // navigateTo 更稳（保留返回），失败再退到 redirectTo
    wx.navigateTo({
      url,
      fail: () => {
        wx.redirectTo({
          url,
          fail: () => wx.showModal({ title: '打不开页面', content: url, showCancel: false }),
        });
      },
    });
  },

  goMembers() {
    if (!this.can('hours')) {
      wx.showToast({ title: '当前角色无加课时权限', icon: 'none' });
      return;
    }
    go('/packageMerchant/pages/members/index');
  },

  goCourses() {
    if (!this.can('course')) {
      wx.showToast({ title: '当前角色无课表权限', icon: 'none' });
      return;
    }
    go('/packageMerchant/pages/courses/index');
  },

  goActivities() {
    if (!this.can('activity')) {
      wx.showToast({ title: '当前角色无活动页权限', icon: 'none' });
      return;
    }
    go('/packageMerchant/pages/activities/index');
  },
});
