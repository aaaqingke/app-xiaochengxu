import { mcall } from '../../utils/api';
import { chooseAndUpload } from '../../utils/upload';

Page({
  noop() {},
  data: {
    loading: true,
    list: [] as any[],
    sheetVisible: false,
    saving: false,
    editingId: '',
    form: { name: '', price: 0, validity: '', hours: 1, coverImage: '', sort: 0, status: 1 },
  },

  onShow() { this.load(); },

  load() {
    this.setData({ loading: true });
    mcall<any>('/admin/products')
      .then((res: any) => this.setData({ loading: false, list: res.list || [] }))
      .catch(() => this.setData({ loading: false }));
  },

  onAdd() {
    this.setData({
      sheetVisible: true,
      editingId: '',
      form: { name: '', price: 0, validity: '60天', hours: 1, coverImage: '', sort: this.data.list.length, status: 1 },
    });
  },

  onEdit(e: any) {
    const id = e.currentTarget.dataset.id;
    const p = this.data.list.find((x: any) => x._id === id);
    if (!p) return;
    this.setData({
      sheetVisible: true,
      editingId: id,
      form: {
        name: p.name || '',
        price: p.price || 0,
        validity: p.validity || '',
        hours: p.hours || 1,
        coverImage: p.coverImage || '',
        sort: p.sort || 0,
        status: p.status === 0 ? 0 : 1,
      },
    });
  },

  closeSheet() { this.setData({ sheetVisible: false }); },

  onName(e: any) { this.setData({ 'form.name': e.detail.value }); },
  onPrice(e: any) { this.setData({ 'form.price': Number(e.detail.value) || 0 }); },
  onValidity(e: any) { this.setData({ 'form.validity': e.detail.value }); },
  onHours(e: any) { this.setData({ 'form.hours': Number(e.detail.value) || 0 }); },
  onSort(e: any) { this.setData({ 'form.sort': Number(e.detail.value) || 0 }); },

  onCover() {
    chooseAndUpload('product', { aspect: 1 })
      .then((id: string) => this.setData({ 'form.coverImage': id }))
      .catch((err: any) => {
        if (err && err.message === '已取消') return;
        wx.showModal({ title: '上传失败', content: (err && err.message) || '未知错误', showCancel: false });
      });
  },

  onSave() {
    const f = this.data.form;
    if (!f.name.trim()) { wx.showToast({ title: '请填写名称', icon: 'none' }); return; }
    this.setData({ saving: true });
    const task = this.data.editingId
      ? mcall<any>('/admin/products/' + this.data.editingId, f, 'PUT')
      : mcall<any>('/admin/products', f, 'POST');

    task
      .then(() => {
        this.setData({ saving: false, sheetVisible: false });
        wx.showToast({ title: '已保存', icon: 'success' });
        this.load();
      })
      .catch((err: any) => {
        this.setData({ saving: false });
        wx.showModal({ title: '保存失败', content: (err && err.message) || '未知错误', showCancel: false });
      });
  },

  onDelete(e: any) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '删除课程卡',
      content: '删除后用户端首页不再展示，确认删除？',
      confirmColor: '#B85C57',
      success: (r: any) => {
        if (!r.confirm) return;
        mcall<any>('/admin/products/' + id, {}, 'DELETE')
          .then(() => { wx.showToast({ title: '已删除', icon: 'none' }); this.load(); })
          .catch((err: any) => wx.showModal({ title: '删除失败', content: (err && err.message) || '未知错误', showCancel: false }));
      },
    });
  },
});
