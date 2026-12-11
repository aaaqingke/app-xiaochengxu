Component({
  properties: {
    title: { type: String, value: '' },
    showBack: { type: Boolean, value: false },
    transparent: { type: Boolean, value: false },
    placeholder: { type: Boolean, value: true },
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
          const statusBar = info.statusBarHeight || 20;
          navHeight = (menu.top - statusBar) * 2 + menu.height;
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
      wx.navigateBack({
        delta: 1,
        fail: () => wx.switchTab({ url: '/pages/home/index' }),
      });
    },
  },
});
