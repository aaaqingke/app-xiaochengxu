import { CONFIG } from '../config';

const TOKEN_KEY = 'st_token';

export function getToken(): string {
  return wx.getStorageSync(TOKEN_KEY) || '';
}
export function setToken(token: string) {
  wx.setStorageSync(TOKEN_KEY, token);
}
export function clearToken() {
  wx.removeStorageSync(TOKEN_KEY);
}

export interface ApiError {
  code: number;
  message: string;
}

/**
 * 统一调用云函数 api
 * 约定响应：{ code, message, data }
 */
export function call<T = any>(path: string, data: any = {}, method = 'GET', token?: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    wx.cloud.callFunction({
      name: CONFIG.apiFunction,
      data: { path, method, data, token: token || getToken() },
      success: (res: any) => {
        const r = (res && res.result) || {};
        if (r.code === 0) {
          resolve(r.data as T);
          return;
        }
        if (r.code === 1001) clearToken();
        reject({ code: r.code || 5001, message: r.message || '请求失败' } as ApiError);
      },
      fail: (err: any) => {
        // 这里失败=云函数没调起来（未部署 / 依赖没装 / 环境不一致 / 代码报错）
        console.error('[cloud] callFunction failed:', path, err);
        const raw = (err && (err.errMsg || err.message)) || '';

        // 未开通云开发：平台层面直接拒绝，跟业务代码无关
        if (raw.indexOf('-601034') >= 0 || raw.indexOf('没有权限') >= 0) {
          reject({ code: 601034, message: '小程序尚未开通云开发', detail: err } as ApiError);
          return;
        }

        const short = raw.replace('cloud.callFunction:fail ', '').slice(0, 60);
        reject({
          code: 5001,
          message: short ? '云函数调用失败：' + short : '网络开小差了',
          detail: err,
        } as ApiError);
      },
    });
  });
}
