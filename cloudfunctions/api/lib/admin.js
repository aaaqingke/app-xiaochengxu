const { verify } = require('./token');
const { col } = require('./db');
const { BizError } = require('./error');

const PERMISSIONS = {
  1: ['members', 'hours', 'course', 'activity', 'teacher', 'shop', 'student'], // 店长
  2: ['members', 'hours', 'course', 'student'], // 教练
  3: ['members', 'hours', 'student'], // 店员
};

function permissionsOf(role) {
  return PERMISSIONS[role] || PERMISSIONS[3];
}

function requirePerm(admin, perm) {
  if (permissionsOf(admin.role).indexOf(perm) < 0) {
    throw new BizError(3003, '当前角色无此操作权限');
  }
}

async function requireAdmin(token) {
  const payload = verify(token);
  if (!payload || !payload.aid) throw new BizError(3003, '请先登录商家端');
  let res;
  try {
    res = await col('admin_user').doc(payload.aid).get();
  } catch (e) {
    throw new BizError(3003, '账号不存在');
  }
  if (!res || !res.data) throw new BizError(3003, '账号不存在');
  if (res.data.status !== 1) throw new BizError(3003, '账号已停用');
  return res.data;
}

/** 脱敏：只有店长及以上可看完整手机号，且需显式请求 */
function maskPhone(p) {
  if (!p) return '';
  return String(p).replace(/^(\d{3})\d{4}(\d{4})$/, '$1****$2');
}

module.exports = { requireAdmin, requirePerm, permissionsOf, maskPhone };
