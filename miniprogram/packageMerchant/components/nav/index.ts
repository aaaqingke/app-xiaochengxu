Component({
  properties: {
    title: { type: String, value: '' },
    showBack: { type: Boolean, value: false },
    bg: { type: String, value: '#5F735F' },
  },
  data: {
    statusBarHeight: 20,
    navHeight: 44,
  },
  lifetimes: {
    attached() {
      let info: any = {};
      try {
        info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
      } catch (e) {}
      let navHeight = 44;
      try {
        const menu = wx.getMenuButtonBoundingClientRect();
        if (menu && menu.height) {
          navHeight = (menu.top - (info.statusBarHeight || 20)) * 2 + menu.height;
        }
      } catch (e) {}
      this.setData({
        statusBarHeight: info.statusBarHeight || 20,
        navHeight,
      });
    },
  },
  methods: {
    onBack() {
      const pages = getCurrentPages();
      if (pages.length > 1) {
        wx.navigateBack({ delta: 1 });
        return;
      }
      // 商家端是独立入口，栈里没有上一页时回用户端首页
      wx.switchTab({
        url: '/pages/home/index',
        fail: () => wx.reLaunch({ url: '/pages/home/index' }),
      });
    },
  },
});
