import { mcall } from '../../utils/api';
import { guardMerchant } from '../../utils/guard';
import { chooseAndUpload } from '../../utils/upload';

Page({
  data: {
    loading: true,
    saving: false,
    form: {
      name: '',
      addresses: [''] as string[],
      address: '',
      phone: '',
    },
    latitude: 0,
    longitude: 0,
    hours: '09:00 - 21:00',
    shopOpen: true,
    tplRemind: '',
    tplNoshow: '',
    envs: [] as any[],
  },

  onShow() {
    guardMerchant();
  },

  onLoad() {
    this.load();
  },

  load() {
    mcall<any>('/admin/shop')
      .then((res: any) => {
        const v = res.venue || {};
        const addresses = v.addresses || [];
        const envs = (res.environments || []).map((e: any) => ({
          caption: e.caption || '',
          imageUrl: e.imageUrl || '',
          bg: e.bg || 'linear-gradient(135deg,#DCD7CC,#BDB6A8)',
        }));
        this.setData({
          form: {
            name: v.name || '',
            addresses: addresses.length ? addresses : [''],
            address: v.address || '',
            phone: v.phone || '',
          },
          latitude: v.latitude || 0,
          longitude: v.longitude || 0,
          hours: (res.status && res.status.hours) || '09:00 - 21:00',
          shopOpen: !(res.status && res.status.open === false),
          tplRemind: (res.templates && res.templates.remind) || '',
          tplNoshow: (res.templates && res.templates.noshow) || '',
          envs,
          loading: false,
        });
      })
      .catch((err: any) => {
        this.setData({ loading: false });
        wx.showModal({ title: '加载失败', content: (err && err.message) || '未知错误', showCancel: false });
      });
  },

  onName(e: any) { this.setData({ 'form.name': e.detail.value }); },
  onAddrInput(e: any) {
    const i = Number(e.currentTarget.dataset.index);
    this.setData({ ['form.addresses[' + i + ']']: e.detail.value });
  },

  onAddAddr() {
    const list = this.data.form.addresses.concat(['']);
    this.setData({ 'form.addresses': list });
  },

  onDelAddr(e: any) {
    const i = Number(e.currentTarget.dataset.index);
    const list = this.data.form.addresses.slice();
    list.splice(i, 1);
    this.setData({ 'form.addresses': list.length ? list : [''] });
  },
  onAddress(e: any) { this.setData({ 'form.address': e.detail.value }); },
  onPhone(e: any) { this.setData({ 'form.phone': e.detail.value }); },
  onHours(e: any) { this.setData({ hours: e.detail.value }); },
  onRemindTpl(e: any) { this.setData({ tplRemind: e.detail.value }); },
  onNoshowTpl(e: any) { this.setData({ tplNoshow: e.detail.value }); },

  onToggleOpen(e: any) {
    this.setData({ shopOpen: !!e.detail.value });
  },

  onPickEnv(e: any) {
    const index = Number(e.currentTarget.dataset.index);
    chooseAndUpload('venue', { aspect: 1.5 })
      .then((fileID: string) => {
        this.setData({ ['envs[' + index + '].imageUrl']: fileID });
        wx.showToast({ title: '图片已上传', icon: 'none' });
      })
      .catch((err: any) => {
        if (err && err.message === '已取消') return;
        wx.showModal({ title: '上传失败', content: (err && err.message) || '未知错误', showCancel: false });
      });
  },

  onEnvCaption(e: any) {
    const index = Number(e.currentTarget.dataset.index);
    this.setData({ ['envs[' + index + '].caption']: e.detail.value });
  },

  onAddEnv() {
    if (this.data.envs.length >= 6) {
      wx.showToast({ title: '最多 6 张', icon: 'none' });
      return;
    }
    this.setData({
      envs: this.data.envs.concat([{ caption: '', imageUrl: '', bg: 'linear-gradient(135deg,#DCD7CC,#BDB6A8)' }]),
    });
  },

  onRemoveEnv(e: any) {
    const index = Number(e.currentTarget.dataset.index);
    const envs = this.data.envs.slice();
    envs.splice(index, 1);
    this.setData({ envs });
  },

  onCreateStaff() {
    wx.showModal({
      title: '创建默认员工账号',
      content: '将创建两个账号（初始密码 st123456）：\ncoach / 教练（绑定 Mino）\nstaff / 店员\n已存在则跳过。',
      success: (r: any) => {
        if (!r.confirm) return;
        wx.showLoading({ title: '创建中', mask: true });
        mcall<any>('/admin/ensure-staff', {}, 'POST')
          .then((res: any) => {
            wx.hideLoading();
            const list = (res && res.created) || [];
            wx.showModal({
              title: '完成',
              content: list.length ? '新建：' + list.join('、') : '账号已存在，无需重复创建',
              showCancel: false,
            });
          })
          .catch((err: any) => {
            wx.hideLoading();
            wx.showModal({ title: '创建失败', content: (err && err.message) || '未知错误', showCancel: false });
          });
      },
    });
  },

  onSave() {
    const f = this.data.form;
    if (!f.name.trim()) {
      wx.showModal({ title: '还差一点', content: '请填写门店名称', showCancel: false });
      return;
    }
    if (!f.address.trim()) {
      wx.showModal({ title: '还差一点', content: '请填写地图定位用的地址', showCancel: false });
      return;
    }

    this.setData({ saving: true });
    mcall<any>('/admin/shop', {
      venue: {
        name: f.name.trim(),
        addresses: (f.addresses || []).map((x: string) => String(x).trim()).filter(Boolean),
        address: f.address.trim(),
        phone: f.phone.trim(),
        latitude: this.data.latitude,
        longitude: this.data.longitude,
      },
      environments: this.data.envs,
    }, 'PUT')
      .then(() =>
        mcall<any>('/admin/shop-status', { open: this.data.shopOpen, hours: this.data.hours }, 'PUT')
      )
      .then(() =>
        mcall<any>('/admin/message-templates', { remind: this.data.tplRemind, noshow: this.data.tplNoshow }, 'PUT')
      )
      .then(() => {
        this.setData({ saving: false });
        wx.showToast({ title: '保存成功', icon: 'success' });
      })
      .catch((err: any) => {
        this.setData({ saving: false });
        wx.showModal({
          title: '保存失败',
          content: ((err && err.message) || '未知错误') + '\n(code ' + ((err && err.code) || '-') + ')',
          showCancel: false,
        });
      });
  },
});
