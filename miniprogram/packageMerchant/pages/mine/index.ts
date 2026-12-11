import { mcall, clearToken, go } from '../../utils/api';
import { guardMerchant } from '../../utils/guard';

const ROLE_PERMS: Record<number, string[]> = {
  1: ['members', 'hours', 'course', 'activity', 'teacher', 'shop'],
  2: ['members', 'hours', 'course'],
  3: ['members', 'hours'],
};

const PERM_LABEL: Record<string, string> = {
  members: '会员查询',
  hours: '课时调整',
  course: '课表管理',
  activity: '活动页管理',
  teacher: '教练管理',
  shop: '门店资料',
  student: '课程名单',
};

Page({
  noop() {},

  data: {
    admin: null as any,
    permissions: [] as any[],
    canTeacher: false,
    canShop: false,
    staffList: [] as any[],
    staffVisible: false,
    creating: false,
    staffForm: { account: '', name: '', role: 3, password: 'st123456' },
  },

  onShow() {
    guardMerchant();
    mcall<any>('/admin/me')
      .then((res: any) => {
        const raw = res.permissions && res.permissions.length ? res.permissions : ROLE_PERMS[res.admin.role] || ROLE_PERMS[3];
        const permissions = raw.map((p: string) => ({ key: p, label: PERM_LABEL[p] || p }));
        this.setData({
          admin: res.admin,
          permissions,
          canTeacher: raw.indexOf('teacher') >= 0,
          canShop: raw.indexOf('shop') >= 0,
        });
        if (raw.indexOf('shop') >= 0) this.loadStaff();
      })
      .catch(() => {
        clearToken();
        go('/packageMerchant/pages/home/index');
      });
  },

  loadStaff() {
    mcall<any>('/admin/staff')
      .then((res: any) => this.setData({ staffList: res.list || [] }))
      .catch(() => {});
  },

  openStaff() {
    this.setData({
      staffVisible: true,
      staffForm: { account: '', name: '', role: 3, password: 'st123456' },
    });
  },

  closeStaff() {
    this.setData({ staffVisible: false });
  },

  onStaffAccount(e: any) { this.setData({ 'staffForm.account': e.detail.value }); },
  onStaffName(e: any) { this.setData({ 'staffForm.name': e.detail.value }); },
  onStaffPassword(e: any) { this.setData({ 'staffForm.password': e.detail.value }); },
  onStaffRole(e: any) { this.setData({ 'staffForm.role': Number(e.currentTarget.dataset.role) }); },

  createStaff() {
    const f = this.data.staffForm;
    if (this.data.creating) return;
    if (!f.account.trim() || !f.name.trim()) {
      wx.showToast({ title: '请填写账号和姓名', icon: 'none' });
      return;
    }
    const roleName = ({ 1: '店长', 2: '教练', 3: '店员' } as any)[f.role];
    wx.showModal({
      title: '确认创建',
      content: '创建「' + f.name.trim() + '」，角色：' + roleName + '？',
      confirmText: '创建',
      success: (r: any) => {
        if (!r.confirm) return;
        this.setData({ creating: true });
        mcall<any>('/admin/staff', {
          account: f.account.trim(),
          name: f.name.trim(),
          role: f.role,
          password: f.password.trim() || 'st123456',
        }, 'POST')
          .then(() => {
            this.setData({ creating: false, staffVisible: false });
            wx.showToast({ title: '已创建', icon: 'success' });
            this.loadStaff();
          })
          .catch((err: any) => {
            this.setData({ creating: false });
            wx.showModal({ title: '创建失败', content: (err && err.message) || '未知错误', showCancel: false });
          });
      },
    });
  },

  onLogout() {
    wx.showModal({
      title: '退出登录',
      content: '退出后需要重新输入账号密码',
      success: (r: any) => {
        if (!r.confirm) return;
        clearToken();
        go('/packageMerchant/pages/home/index');
      },
    });
  },

  goTeachers() {
    wx.navigateTo({ url: '/packageMerchant/pages/teachers/index' });
  },

  goShop() {
    wx.navigateTo({ url: '/packageMerchant/pages/shop/index' });
  },

  onVersionTap() {
    const now = Date.now();
    const last = (this as any).__last || 0;
    (this as any).__count = now - last < 700 ? ((this as any).__count || 0) + 1 : 0;
    (this as any).__last = now;

    if ((this as any).__count >= 4) {
      (this as any).__count = 0;
      wx.navigateTo({
        url: '/packageMerchant/pages/my-courses/index',
        fail: () => wx.showToast({ title: '打不开', icon: 'none' }),
      });
    }
  },

  onBackToUser() {
    wx.reLaunch({ url: '/pages/home/index' });
  },
});
