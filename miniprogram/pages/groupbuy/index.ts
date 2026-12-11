Page({
  data: {
    link: 'http://dpurl.cn/bg2z1hTz',
  },

  onCopy() {
    wx.setClipboardData({
      data: this.data.link,
      success: () => wx.showToast({ title: '链接已复制，粘贴到浏览器打开', icon: 'none' }),
    });
  },

  onShareAppMessage() {
    return { title: 'ST Alive 普拉提 · 美团团购', path: '/pages/groupbuy/index' };
  },
});
