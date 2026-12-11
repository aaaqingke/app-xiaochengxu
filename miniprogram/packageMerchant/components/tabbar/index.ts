Component({
  properties: {
    active: { type: Number, value: 0 },
  },
  data: {
    items: [
      { text: '首页', path: '/packageMerchant/pages/home/index', icon: '/assets/tabbar-m/home.png', iconActive: '/assets/tabbar-m/home-on.png' },
      { text: '会员', path: '/packageMerchant/pages/members/index', icon: '/assets/tabbar-m/group.png', iconActive: '/assets/tabbar-m/group-on.png' },
      { text: '课表', path: '/packageMerchant/pages/courses/index', icon: '/assets/tabbar-m/calendar.png', iconActive: '/assets/tabbar-m/calendar-on.png' },
      { text: '活动', path: '/packageMerchant/pages/activities/index', icon: '/assets/tabbar-m/ticket.png', iconActive: '/assets/tabbar-m/ticket-on.png' },
      { text: '我的', path: '/packageMerchant/pages/mine/index', icon: '/assets/tabbar-m/user.png', iconActive: '/assets/tabbar-m/user-on.png' },
    ],
  },
  methods: {
    onTap(e: any) {
      const index = Number(e.currentTarget.dataset.index);
      if (index === this.data.active) return;
      wx.redirectTo({
        url: this.data.items[index].path,
        fail: (err: any) => {
          wx.showToast({ title: '页面打开失败：' + ((err && err.errMsg) || ''), icon: 'none' });
        },
      });
    },
  },
});
