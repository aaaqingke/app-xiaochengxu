import { call, setToken, clearToken } from './request';

let loginTask: Promise<any> | null = null;

/** 静默登录：打开小程序即建立用户身份，不触发任何授权弹窗 */
function getAppSafe(): any {
  let app: any = null;
  try {
    app = getApp();
  } catch (e) {}
  if (!app) app = { globalData: {} };
  if (!app.globalData) app.globalData = {};
  return app;
}

export function ensureLogin(force = false): Promise<any> {
  const app: any = getAppSafe();
  if (!force && app.globalData.user) {
    return Promise.resolve(app.globalData.user);
  }
  if (loginTask) return loginTask;

  loginTask = call<any>('/auth/login', {}, 'POST')
    .then((data: any) => {
      setToken(data.token);
      app.globalData.user = data.user;
      loginTask = null;
      return data.user;
    })
    .catch((err: any) => {
      loginTask = null;
      throw err;
    });

  return loginTask;
}

/** 授权手机号：code 来自 button open-type="getPhoneNumber" */
export function bindPhone(code: string): Promise<any> {
  return call<any>('/auth/phone', { code }, 'POST').then((data: any) => {
    const app: any = getAppSafe();
    if (app.globalData.user) {
      app.globalData.user.phoneMasked = data.phoneMasked;
      app.globalData.user.phoneAuthorized = true;
    }
    return data;
  });
}

export function logout() {
  const app: any = getAppSafe();
  app.globalData.user = null;
  clearToken();
}
