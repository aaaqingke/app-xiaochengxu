import { mcall, uuid } from '../../utils/api';
import { guardMerchant } from '../../utils/guard';
import { formatDateTime } from '../../../utils/format';

const REASONS = [
  { key: 'purchase', label: '购课' },
  { key: 'gift', label: '赠送' },
  { key: 'makeup', label: '补课' },
  { key: 'correction', label: '纠错' },
  { key: 'other', label: '其他' },
];

Page({
  data: {
    keyword: '',
    list: [] as any[],
    loading: false,
    searched: false,

    detail: null as any,
    lastVisit: null as any,
    visitCount: 0,
    logs: [] as any[],
    detailVisible: false,

    hoursVisible: false,
    reasons: REASONS,
    form: { type: 1, hours: 1, reason: 'purchase', remark: '' },
    submitting: false,
  },

  onKeyword(e: any) {
    this.setData({ keyword: e.detail.value });
    if (this.__timer) clearTimeout(this.__timer);
    this.__timer = setTimeout(() => this.search(), 300);
  },

  onSearch() {
    this.search();
  },

  search() {
    const keyword = this.data.keyword.trim();
    if (!keyword) {
      this.setData({ list: [], searched: false });
      return;
    }
    this.setData({ loading: true, searched: true });
    mcall<any>('/admin/members', { keyword })
      .then((res: any) => this.setData({ list: res.list || [], loading: false }))
      .catch((err: any) => {
        this.setData({ loading: false });
        wx.showToast({ title: (err && err.message) || '搜索失败', icon: 'none' });
      });
  },

  onSelect(e: any) {
    const id = e.currentTarget.dataset.id;
    wx.showLoading({ title: '加载中', mask: true });
    mcall<any>('/admin/members/' + id)
      .then((res: any) => {
        wx.hideLoading();
        const logs = (res.ledger || []).map((l: any) => ({
          ...l,
          timeText: formatDateTime(l.createdAt),
          text: l.reasonText || l.remark || '课时调整',
          changeText: (l.changeHours > 0 ? '+' : '') + l.changeHours,
          plus: l.changeHours > 0,
        }));
        this.setData({
          detail: res.member,
          logs,
          lastVisit: res.lastVisit || null,
          visitCount: res.visitCount || 0,
          detailVisible: true,
        });
      })
      .catch((err: any) => {
        wx.hideLoading();
        wx.showToast({ title: (err && err.message) || '加载失败', icon: 'none' });
      });
  },

  onCallMember(e: any) {
    const phone = e.currentTarget.dataset.phone;
    if (!phone) return;
    wx.makePhoneCall({ phoneNumber: phone, fail: () => {} });
  },

  closeDetail() {
    this.setData({ detailVisible: false, detail: null });
  },

  openHours(e: any) {
    const type = Number(e.currentTarget.dataset.type || 1);
    this.setData({
      hoursVisible: true,
      form: { type, hours: 1, reason: 'purchase', remark: '' },
    });
  },

  closeHours() {
    this.setData({ hoursVisible: false });
  },

  noop() {},

  onType(e: any) {
    this.setData({ 'form.type': Number(e.currentTarget.dataset.type) });
  },

  onStepper(e: any) {
    const delta = Number(e.currentTarget.dataset.delta);
    const next = Math.max(1, Math.min(999, this.data.form.hours + delta));
    this.setData({ 'form.hours': next });
  },

  onHoursInput(e: any) {
    const v = Number(e.detail.value);
    this.setData({ 'form.hours': isNaN(v) ? 1 : v });
  },

  onReason(e: any) {
    this.setData({ 'form.reason': e.currentTarget.dataset.key });
  },

  onRemark(e: any) {
    this.setData({ 'form.remark': e.detail.value });
  },

  submit() {
    const d = this.data.detail;
    const f = this.data.form;
    if (!d || this.data.submitting) return;
    if (!f.hours || f.hours < 1) {
      wx.showToast({ title: '课时数至少为 1', icon: 'none' });
      return;
    }
    if (f.reason === 'other' && !f.remark.trim()) {
      wx.showToast({ title: '选择「其他」请填写备注', icon: 'none' });
      return;
    }

    const delta = f.type === 1 ? f.hours : -f.hours;
    const reasonLabel = (REASONS.find((r) => r.key === f.reason) || REASONS[0]).label;
    const actionText = delta > 0 ? '增加' : '扣减';

    wx.showModal({
      title: '确认调整',
      content:
        '确认' + actionText + '「' + d.nickname + '」' + Math.abs(delta) + ' 节课时吗？该操作不可撤销。\n原因：' +
        reasonLabel + '\n调整后剩余 ' + (d.remainingHours + delta) + ' 课时。',
      confirmText: '确认调整',
      confirmColor: delta > 0 ? '#5F735F' : '#E5484D',
      success: (r: any) => {
        if (r.confirm) this.doSubmit(delta);
      },
    });
  },

  doSubmit(delta: number) {
    const d = this.data.detail;
    this.setData({ submitting: true });
    wx.showLoading({ title: '提交中', mask: true });

    mcall<any>(
      '/admin/members/' + d.id + '/hours',
      {
        changeHours: delta,
        reason: this.data.form.reason,
        remark: this.data.form.remark.trim(),
        requestId: uuid(),
      },
      'POST'
    )
      .then((res: any) => {
        wx.hideLoading();
        this.setData({ submitting: false, hoursVisible: false });
        wx.showToast({ title: res.duplicate ? '已处理过，未重复变更' : '已提交', icon: 'none' });
        this.onSelect({ currentTarget: { dataset: { id: d.id } } });
        this.search();
      })
      .catch((err: any) => {
        wx.hideLoading();
        this.setData({ submitting: false });
        wx.showModal({
          title: '提交失败',
          content: ((err && err.message) || '未知错误') + '\n(code ' + ((err && err.code) || '-') + ')',
          showCancel: false,
        });
      });
  },
});
