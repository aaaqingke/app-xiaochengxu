import { mcall, getToken, clearToken } from './api';

function kick() {
  clearToken();
  wx.reLaunch({
    url: '/pages/home/index',
    fail: () => wx.switchTab({ url: '/pages/home/index' }),
  });
}

/**
 * 商家端页面的统一守卫：
 * 没有 token 或服务端判定不是管理员，直接踢回用户端首页
 */
export function guardMerchant(allowGuest = false): Promise<boolean> {
  return new Promise((resolve) => {
    if (!getToken()) {
      // 登录页允许停留；其他页面没凭证直接踢回用户端
      if (!allowGuest) kick();
      resolve(false);
      return;
    }
    mcall<any>('/admin/me')
      .then(() => resolve(true))
      .catch(() => {
        kick();
        resolve(false);
      });
  });
}
