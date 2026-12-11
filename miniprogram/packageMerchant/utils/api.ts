import { call } from '../../utils/request';

const KEY = 'st_merchant_token';

export function getToken(): string {
  return wx.getStorageSync(KEY) || '';
}

export function setToken(token: string) {
  wx.setStorageSync(KEY, token);
}

export function clearToken() {
  wx.removeStorageSync(KEY);
}

export function mcall<T = any>(path: string, data: any = {}, method = 'GET'): Promise<T> {
  return call<T>(path, data, method, getToken());
}

export function go(path: string) {
  wx.redirectTo({ url: path });
}

export function uuid(): string {
  return Date.now() + '_' + Math.random().toString(36).slice(2, 9);
}
