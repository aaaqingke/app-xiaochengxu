import { call } from '../../utils/request';
import { ensureLogin } from '../../utils/auth';
import { formatDateTime } from '../../utils/format';

Page({
  data: {
    balance: 0,
    list: [] as any[],
    page: 1,
    hasMore: false,
    loading: true,
  },

  onLoad() {
    ensureLogin()
      .then(() => this.load(1))
      .catch(() => this.setData({ loading: false }));
  },

  load(page: number) {
    call<any>('/user/hours/ledger', { page, size: 20 })
      .then((res: any) => {
        const list = (res.list || []).map((l: any) => ({
          ...l,
          timeText: formatDateTime(l.createdAt),
          plus: l.changeHours > 0,
          changeText: (l.changeHours > 0 ? '+' : '') + l.changeHours,
        }));
        this.setData({
          balance: res.balance,
          list: page === 1 ? list : this.data.list.concat(list),
          page: res.page,
          hasMore: !!res.hasMore,
          loading: false,
        });
      })
      .catch(() => this.setData({ loading: false }));
  },

  onReachBottom() {
    if (this.data.hasMore && !this.data.loading) this.load(this.data.page + 1);
  },

  onGoSchedule() {
    wx.switchTab({ url: '/pages/schedule/index' });
  },
});
