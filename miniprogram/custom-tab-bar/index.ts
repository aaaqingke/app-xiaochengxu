Component({
  data: {
    selected: 0,
    hidden: false,
    list: [
      { pagePath: '/pages/home/index', text: '场馆首页', icon: '/assets/tabbar/home.png', iconActive: '/assets/tabbar/home-on.png' },
      { pagePath: '/pages/schedule/index', text: '课程预约', icon: '/assets/tabbar/calendar.png', iconActive: '/assets/tabbar/calendar-on.png' },
      { pagePath: '/pages/mine/index', text: '个人中心', icon: '/assets/tabbar/user.png', iconActive: '/assets/tabbar/user-on.png' },
    ],
  },
  methods: {
    onTap(e: any) {
      const index = Number(e.currentTarget.dataset.index);
      if (index === this.data.selected) return;

      // 轻震动 + 立即切换选中态，动效在点击瞬间就给到反馈
      wx.vibrateShort({ type: 'light' });
      this.setData({ selected: index });
      wx.switchTab({ url: this.data.list[index].pagePath });
    },
  },
});
