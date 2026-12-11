import { mcall } from '../../utils/api';
import { guardMerchant } from '../../utils/guard';
import { chooseAndUpload } from '../../utils/upload';

const EMPTY = {
  name: '',
  title: '',
  yearsExp: 0,
  intro: '',
  certifications: '',
  specialties: '',
  avatarUrl: '',
  coverUrl: '',
  isFeatured: false,
  sort: 0,
  status: 1,
};

Page({
  data: {
    list: [] as any[],
    loading: true,
    sheetVisible: false,
    editingId: '',
    form: { ...EMPTY } as any,
    saving: false,
  },

  onShow() {
    guardMerchant();
    this.load();
  },

  load() {
    this.setData({ loading: true });
    mcall<any>('/admin/teachers')
      .then((res: any) => this.setData({ list: res.list || [], loading: false }))
      .catch((err: any) => {
        this.setData({ loading: false });
        wx.showToast({ title: (err && err.message) || '加载失败', icon: 'none' });
      });
  },

  onAdd() {
    this.setData({ sheetVisible: true, editingId: '', form: { ...EMPTY } });
  },

  onEdit(e: any) {
    const id = e.currentTarget.dataset.id;
    const t = this.data.list.find((i: any) => i.id === id);
    if (!t) return;
    this.setData({
      sheetVisible: true,
      editingId: id,
      form: {
        name: t.name,
        title: t.title,
        yearsExp: t.yearsExp,
        intro: t.intro,
        certifications: (t.certifications || []).join('\n'),
        specialties: (t.specialties || []).join('，'),
        avatarUrl: t.avatarUrl,
        coverUrl: t.coverUrl,
        isFeatured: t.isFeatured,
        sort: t.sort,
        status: t.status,
      },
    });
  },

  closeSheet() {
    this.setData({ sheetVisible: false });
  },

  noop() {},

  onPickAvatar() {
    chooseAndUpload('teacher/avatar', { aspect: 1 })
      .then((fileID: string) => {
        this.setData({ 'form.avatarUrl': fileID });
        wx.showToast({ title: '头像已上传', icon: 'none' });
      })
      .catch((err: any) => {
        if (err && err.message === '已取消') return;
        wx.showModal({ title: '上传失败', content: (err && err.message) || '未知错误', showCancel: false });
      });
  },

  onName(e: any) {
    this.setData({ 'form.name': e.detail.value });
  },
  onTitle(e: any) {
    this.setData({ 'form.title': e.detail.value });
  },
  onYears(e: any) {
    this.setData({ 'form.yearsExp': Number(e.detail.value) || 0 });
  },
  onIntro(e: any) {
    this.setData({ 'form.intro': e.detail.value });
  },
  onCerts(e: any) {
    this.setData({ 'form.certifications': e.detail.value });
  },
  onSpecialties(e: any) {
    this.setData({ 'form.specialties': e.detail.value });
  },
  onSort(e: any) {
    this.setData({ 'form.sort': Number(e.detail.value) || 0 });
  },
  onFeatured(e: any) {
    this.setData({ 'form.isFeatured': e.detail.value });
  },
  onStatus(e: any) {
    this.setData({ 'form.status': e.detail.value ? 1 : 0 });
  },

  onDelete(e: any) {
    const id = e.currentTarget.dataset.id;
    const t = this.data.list.find((i: any) => i.id === id);
    wx.showModal({
      title: '删除教练',
      content: '将删除「' + (t ? t.name : '') + '」。历史课程会保留老师名字，首页与详情页不再展示。\n有未开始的课程时无法删除。',
      confirmText: '删除',
      confirmColor: '#E5484D',
      success: (r: any) => {
        if (!r.confirm) return;
        wx.showLoading({ title: '删除中', mask: true });
        mcall<any>('/admin/teachers/' + id, {}, 'DELETE')
          .then(() => {
            wx.hideLoading();
            wx.showToast({ title: '已删除', icon: 'none' });
            this.load();
          })
          .catch((err: any) => {
            wx.hideLoading();
            wx.showModal({
              title: '删除失败',
              content: (err && err.message) || '操作失败',
              showCancel: false,
            });
          });
      },
    });
  },

  onSave() {
    const f = this.data.form;
    if (!f.name.trim()) {
      wx.showToast({ title: '请填写教练姓名', icon: 'none' });
      return;
    }
    this.setData({ saving: true });
    const task = this.data.editingId
      ? mcall<any>('/admin/teachers/' + this.data.editingId, f, 'PUT')
      : mcall<any>('/admin/teachers', f, 'POST');

    task
      .then(() => {
        this.setData({ saving: false, sheetVisible: false });
        wx.showToast({ title: '已保存', icon: 'success' });
        this.load();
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
