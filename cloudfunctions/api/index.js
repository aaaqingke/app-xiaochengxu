const cloud = require('wx-server-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

const { dispatch } = require('./router');
const { ok, fail, BizError } = require('./lib/error');

// 注册业务路由（必须在 router 之后 require）
require('./handlers/auth');
require('./handlers/user');
require('./handlers/config');
require('./handlers/home');
require('./handlers/course');
require('./handlers/booking');
require('./handlers/space');
require('./handlers/admin');
require('./handlers/admin-course');
require('./handlers/admin-content');
require('./handlers/smoke');

exports.main = async (event = {}) => {
  const { OPENID } = cloud.getWXContext();
  try {
    const data = await dispatch(event, { openid: OPENID });
    return ok(data);
  } catch (err) {
    if (err instanceof BizError) {
      return fail(err.code, err.message);
    }
    console.error('[api] unhandled error', err);
    return fail(5001, '系统繁忙，请稍后再试');
  }
};
