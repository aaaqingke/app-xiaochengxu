import { call } from '../../utils/request';
import { ensureLogin } from '../../utils/auth';
import { chooseAndUpload } from '../../utils/upload';

const GOALS = ['体态改善', '核心力量', '产后修复', '减脂塑形', '柔韧平衡', '缓解腰痛'];

Page({
  data: {
    loading: true,
    saving: false,
    goals: GOALS,
    genderOptions: [
      { value: 0, label: '保密' },
      { value: 1, label: '男' },
      { value: 2, label: '女' },
    ],
    form: {
      nickname: '',
      avatarUrl: '',
      gender: 0,
      age: 0,
      height: 0,
      weight: 0,
      monthlyTarget: 8,
      goalList: [] as string[],
    },
    initial: 'S',
  },

  onLoad() {
    this.load();
  },

  load() {
    this.setData({ loading: true });
    ensureLogin()
      .then(() => call<any>('/user/profile'))
      .then((u: any) => {
        const goalList = u.goal ? String(u.goal).split(/[、,，]/).filter(Boolean) : [];
        this.setData({
          loading: false,
          initial: (u.nickname || 'S').slice(0, 1).toUpperCase(),
          form: {
            nickname: u.nickname || '',
            avatarUrl: u.avatarUrl || '',
            gender: u.gender || 0,
            age: u.age || 0,
            height: u.height || 0,
            weight: u.weight || 0,
            monthlyTarget: u.monthlyTarget || 8,
            goalList,
          },
        });
      })
      .catch((err: any) => {
        this.setData({ loading: false });
        wx.showModal({ title: '加载失败', content: (err && err.message) || '未知错误', showCancel: false });
      });
  },

  onAvatar() {
    chooseAndUpload('avatar', { aspect: 1 })
      .then((fileID: string) => {
        this.setData({ 'form.avatarUrl': fileID });
        wx.showToast({ title: '头像已上传', icon: 'none' });
      })
      .catch((err: any) => {
        if (err && err.message === '已取消') return;
        wx.showModal({ title: '上传失败', content: (err && err.message) || '未知错误', showCancel: false });
      });
  },

  onNickname(e: any) {
    this.setData({ 'form.nickname': e.detail.value });
  },

  onGender(e: any) {
    this.setData({ 'form.gender': Number(e.currentTarget.dataset.value) });
  },

  onAge(e: any) {
    this.setData({ 'form.age': Number(String(e.detail.value).replace(/\D/g, '').slice(0, 2)) });
  },

  onHeight(e: any) {
    this.setData({ 'form.height': Number(String(e.detail.value).replace(/\D/g, '').slice(0, 3)) });
  },

  onWeight(e: any) {
    this.setData({ 'form.weight': Number(String(e.detail.value).replace(/\D/g, '').slice(0, 3)) });
  },

  onTarget(e: any) {
    const delta = Number(e.currentTarget.dataset.delta);
    const next = Math.min(31, Math.max(1, (this.data.form.monthlyTarget || 1) + delta));
    this.setData({ 'form.monthlyTarget': next });
  },

  onGoal(e: any) {
    const g = e.currentTarget.dataset.goal;
    const list = this.data.form.goalList.slice();
    const i = list.indexOf(g);
    if (i >= 0) list.splice(i, 1);
    else list.push(g);
    this.setData({ 'form.goalList': list });
  },

  onSave() {
    const f = this.data.form;
    if (!f.nickname.trim()) {
      wx.showToast({ title: '请填写昵称', icon: 'none' });
      return;
    }
    if (f.age && (f.age < 10 || f.age > 99)) {
      wx.showToast({ title: '年龄需在 10-99 之间', icon: 'none' });
      return;
    }

    this.setData({ saving: true });
    call<any>(
      '/user/profile',
      {
        nickname: f.nickname.trim(),
        avatarUrl: f.avatarUrl,
        gender: f.gender,
        age: f.age || 0,
        height: f.height || 0,
        weight: f.weight || 0,
        monthlyTarget: f.monthlyTarget,
        goal: f.goalList.join('、'),
      },
      'PUT'
    )
      .then(() => {
        this.setData({ saving: false });
        wx.showToast({ title: '保存成功', icon: 'success' });
        setTimeout(() => wx.navigateBack({ delta: 1 }), 700);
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
