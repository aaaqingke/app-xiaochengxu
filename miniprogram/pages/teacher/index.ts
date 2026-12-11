import { call } from '../../utils/request';

const FALLBACK_PRODUCTS = [
  { id: 'p1', name: '私教 90 分钟', durationText: '90 分钟', priceText: '1020.00', hours: 2, bg: 'linear-gradient(135deg,#D9D2C6,#B9AE9C)' },
  { id: 'p2', name: '团课', durationText: '60 分钟', priceText: '280.00', hours: 1, bg: 'linear-gradient(135deg,#CFD6CC,#A8B5A6)' },
  { id: 'p3', name: '1V1 私教', durationText: '60 分钟', priceText: '680.00', hours: 1, bg: 'linear-gradient(135deg,#DCD3D1,#BFA9A6)' },
];

Page({
  data: {
    statusBarHeight: 20,
    teacher: {
      name: 'Cici',
      title: '资深教练',
      intro: '',
      certifications: [] as string[],
    } as any,
    initial: 'C',
    coverBg: 'linear-gradient(135deg,#C6CEC2 0%,#9AAE9C 100%)',
    coverImage: '',
    avatarUrl: '',
    products: FALLBACK_PRODUCTS as any[],
    favorited: false,
    loading: true,
  },

  onLoad(options: any) {
    let info: any = {};
    try {
      info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
    } catch (e) {}
    this.setData({ statusBarHeight: info.statusBarHeight || 20 });

    const id = options && options.id;
    if (id) this.loadTeacher(id);
    else this.setData({ loading: false });
  },

  loadTeacher(id: string) {
    call<any>('/teachers/' + id)
      .then((t: any) => {
        if (!t) return;
        this.setData({
          loading: false,
          teacher: t,
          initial: (t.name || '').slice(0, 1).toUpperCase(),
          coverBg: 'linear-gradient(135deg,#C6CEC2 0%,#9AAE9C 100%)',
          coverImage: t.coverUrl || '',
          avatarUrl: t.avatarUrl || '',
        });
      })
      .catch(() => this.setData({ loading: false }));
  },

  onBack() {
    wx.navigateBack({ delta: 1 });
  },

  onFav() {
    this.setData({ favorited: !this.data.favorited });
    wx.showToast({ title: this.data.favorited ? '已收藏' : '已取消收藏', icon: 'none' });
  },

  onSchedule() {
    wx.switchTab({ url: '/pages/schedule/index' });
  },

  onShareAppMessage() {
    return { title: this.data.teacher.name + ' · ST Alive', path: '/pages/teacher/index?id=' + (this.data.teacher.id || '') };
  },
});
