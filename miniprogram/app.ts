import { CONFIG } from './config';
import { ensureLogin } from './utils/auth';

App({
  globalData: {
    user: null as any,
    config: null as any,
  },
  onLaunch() {
    if (!wx.cloud) {
      console.error('[app] 请使用 2.2.3 或以上的基础库以使用云能力');
      return;
    }
    wx.cloud.init({
      env: CONFIG.cloudEnv || undefined,
      traceUser: true,
    });
    // 选择图片等隐私接口的授权兜底
    try {
      if (typeof wx.onNeedPrivacyAuthorization === 'function') {
        wx.onNeedPrivacyAuthorization((resolve: any) => {
          wx.showModal({
            title: '隐私保护提示',
            content: '选择图片需要使用相册权限，仅用于上传门店素材。',
            confirmText: '同意',
            success: (r: any) => resolve({ event: r.confirm ? 'agree' : 'disagree' }),
            fail: () => resolve({ event: 'disagree' }),
          });
        });
      }
    } catch (e) {}

    // 静默登录：不弹任何授权框
    ensureLogin().catch((err: any) => {
      console.warn('[app] 静默登录失败，请确认云函数 api 已部署', err);
    });
  },
});
