import { mcall } from '../../utils/api';
import { guardMerchant } from '../../utils/guard';
import { chooseAndUpload } from '../../utils/upload';

const EMPTY_BANNER = { title: '', subtitle: '', imageUrl: '', bg: '', sort: 0, status: 1, startDate: '', endDate: '' };
const EMPTY_ACT = { title: '', subtitle: '', tag: '', dateText: '', content: '', imageUrl: '', status: 1 };

Page({
  data: {
    tab: 0,
    banners: [] as any[],
    activities: [] as any[],
    loading: true,

    sheetVisible: false,
    editingId: '',
    form: { ...EMPTY_BANNER } as any,

    actVisible: false,
    actId: '',
    actForm: { ...EMPTY_ACT } as any,

    saving: false,
  },

  onShow() {
    guardMerchant();
    this.loadAll();
  },

  onTab(e: any) {
    this.setData({ tab: Number(e.currentTarget.dataset.tab) });
  },

  loadAll() {
    this.setData({ loading: true });
    Promise.all([
      mcall<any>('/admin/banners').catch(() => ({ list: [] })),
      mcall<any>('/admin/activities').catch(() => ({ list: [] })),
    ])
      .then(([b, a]: any[]) => {
        this.setData({ banners: b.list || [], activities: a.list || [], loading: false });
      })
      .catch(() => this.setData({ loading: false }));
  },

  /* ---------- Banner ---------- */

  onAddBanner() {
    this.setData({
      sheetVisible: true,
      editingId: '',
      form: {
        title: '',
        subtitle: '',
        imageUrl: '',
        bg: '',
        linkType: 'none',
        linkValue: '',
        sort: 0,
        status: 1,
        startDate: '',
        endDate: '',
      },
    });
  },

  onEdit(e: any) {
    const id = e.currentTarget.dataset.id;
    const b = this.data.banners.find((i: any) => i.id === id);
    if (!b) return;
    this.setData({
      sheetVisible: true,
      editingId: id,
      form: {
        title: b.title,
        subtitle: b.subtitle,
        imageUrl: b.imageUrl,
        bg: b.bg,
        linkType: b.linkType,
        linkValue: b.linkValue,
        sort: b.sort,
        status: b.status,
        startDate: b.startDate,
        endDate: b.endDate,
      },
    });
  },

  closeSheet() {
    this.setData({ sheetVisible: false });
  },

  noop() {},

  onToggle(e: any) {
    const id = e.currentTarget.dataset.id;
    const b = this.data.banners.find((i: any) => i.id === id);
    if (!b) return;
    const next = b.status === 1 ? 0 : 1;
    mcall<any>(
      '/admin/banners/' + id,
      {
        title: b.title,
        subtitle: b.subtitle,
        imageUrl: b.imageUrl,
        bg: b.bg,
        linkType: b.linkType,
        linkValue: b.linkValue,
        sort: b.sort,
        status: next,
        startDate: b.startDate,
        endDate: b.endDate,
      },
      'PUT'
    )
      .then(() => {
        wx.showToast({ title: next ? '已启用' : '已停用', icon: 'none' });
        this.loadAll();
      })
      .catch((err: any) => wx.showToast({ title: (err && err.message) || '操作失败', icon: 'none' }));
  },

  onPickImage() {
    chooseAndUpload('banner', { aspect: 16 / 9 })
      .then((fileID: string) => {
        this.setData({ 'form.imageUrl': fileID });
        wx.showToast({ title: '图片已上传', icon: 'none' });
      })
      .catch((err: any) => {
        if (err && err.message === '已取消') return;
        wx.showModal({ title: '上传失败', content: (err && err.message) || '未知错误', showCancel: false });
      });
  },

  onTitle(e: any) {
    this.setData({ 'form.title': e.detail.value });
  },
  onSubtitle(e: any) {
    this.setData({ 'form.subtitle': e.detail.value });
  },
  onLinkType(e: any) {
    this.setData({ 'form.linkType': e.currentTarget.dataset.type });
  },

  onLinkValue(e: any) {
    this.setData({ 'form.linkValue': e.detail.value });
  },

  onSort(e: any) {
    this.setData({ 'form.sort': Number(e.detail.value) || 0 });
  },
  onStatus(e: any) {
    this.setData({ 'form.status': e.detail.value ? 1 : 0 });
  },
  onStart(e: any) {
    this.setData({ 'form.startDate': e.detail.value });
  },
  onEnd(e: any) {
    this.setData({ 'form.endDate': e.detail.value });
  },

  onSave() {
    const f = this.data.form;
    if (!f.imageUrl && !f.bg) {
      wx.showModal({ title: '还没有图片', content: '请先点击上传区选择一张图片，上传成功后再保存。', showCancel: false });
      return;
    }
    this.setData({ saving: true });
    const task = this.data.editingId
      ? mcall<any>('/admin/banners/' + this.data.editingId, f, 'PUT')
      : mcall<any>('/admin/banners', f, 'POST');

    task
      .then(() => {
        this.setData({ saving: false, sheetVisible: false });
        wx.showToast({ title: '保存成功', icon: 'success' });
        this.loadAll();
      })
      .catch((err: any) => {
        this.setData({ saving: false });
        wx.showModal({
          title: 'Banner 保存失败',
          content: ((err && err.message) || '未知错误') + '\n(code ' + ((err && err.code) || '-') + ')',
          showCancel: false,
        });
      });
  },

  /* ---------- 活动详情 ---------- */

  onEditAct(e: any) {
    const id = e.currentTarget.dataset.id;
    const a = this.data.activities.find((i: any) => i.id === id);
    if (!a) return;
    this.setData({
      actVisible: true,
      actId: id,
      actForm: {
        title: a.title,
        subtitle: a.subtitle,
        tag: a.tag,
        dateText: a.dateText,
        content: a.content,
        imageUrl: a.imageUrl,
        status: a.status,
      },
    });
  },

  closeAct() {
    this.setData({ actVisible: false });
  },

  onPickActImage() {
    chooseAndUpload('activity', { aspect: 16 / 9 })
      .then((fileID: string) => {
        this.setData({ 'actForm.imageUrl': fileID });
        wx.showToast({ title: '图片已上传', icon: 'none' });
      })
      .catch((err: any) => {
        if (err && err.message === '已取消') return;
        wx.showModal({ title: '上传失败', content: (err && err.message) || '未知错误', showCancel: false });
      });
  },

  onActTitle(e: any) {
    this.setData({ 'actForm.title': e.detail.value });
  },
  onActSubtitle(e: any) {
    this.setData({ 'actForm.subtitle': e.detail.value });
  },
  onActTag(e: any) {
    this.setData({ 'actForm.tag': e.detail.value });
  },
  onActDate(e: any) {
    this.setData({ 'actForm.dateText': e.detail.value });
  },
  onActContent(e: any) {
    this.setData({ 'actForm.content': e.detail.value });
  },
  onActStatus(e: any) {
    this.setData({ 'actForm.status': e.detail.value ? 1 : 0 });
  },

  onSaveAct() {
    const f = this.data.actForm;
    if (!f.title.trim()) {
      wx.showToast({ title: '请填写活动标题', icon: 'none' });
      return;
    }
    this.setData({ saving: true });
    mcall<any>('/admin/activities/' + this.data.actId, f, 'PUT')
      .then(() => {
        this.setData({ saving: false, actVisible: false });
        wx.showToast({ title: '已同步到用户端', icon: 'success' });
        this.loadAll();
      })
      .catch((err: any) => {
        this.setData({ saving: false });
        wx.showModal({
          title: '活动保存失败',
          content: ((err && err.message) || '未知错误') + '\n(code ' + ((err && err.code) || '-') + ')',
          showCancel: false,
        });
      });
  },
});
