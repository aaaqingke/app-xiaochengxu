const { verify } = require('./token');
const { col } = require('./db');
const { BizError } = require('./error');

async function requireUser(token) {
  const payload = verify(token);
  if (!payload || !payload.uid) {
    throw new BizError(1001, '登录已失效，请重新进入小程序');
  }
  let res;
  try {
    res = await col('user').doc(payload.uid).get();
  } catch (e) {
    throw new BizError(1001, '用户不存在');
  }
  if (!res || !res.data) {
    throw new BizError(1001, '用户不存在');
  }
  if (res.data.status === 2) {
    throw new BizError(3003, '账号已被禁用');
  }
  return res.data;
}

module.exports = { requireUser };
