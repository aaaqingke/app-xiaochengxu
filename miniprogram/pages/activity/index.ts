import { call } from '../../utils/request';

Page({
  data: {
    activity: null as any,
    paragraphs: [] as string[],
    loading: true,
  },

  onLoad(options: any) {
    const id = (options && options.id) || '';
    if (!id) {
      this.setData({ loading: false });
      return;
    }
    call<any>('/activities/' + id)
      .then((a: any) => {
        if (!a) {
          this.setData({ loading: false });
          return;
        }
        const paragraphs = String(a.content || '')
          .split('\n')
          .map((s: string) => s.trim());
        this.setData({ activity: a, paragraphs, loading: false });
      })
      .catch(() => this.setData({ loading: false }));
  },

  onCta() {
    wx.switchTab({ url: '/pages/schedule/index' });
  },

  onShareAppMessage() {
    const a = this.data.activity;
    return {
      title: a ? a.title : 'ST Alive 普拉提工作室',
      path: '/pages/activity/index?id=' + (a ? a.id : ''),
    };
  },
});
