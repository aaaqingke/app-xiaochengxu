const { route } = require('../router');
const { col } = require('../lib/db');
const { requireUser } = require('../lib/auth');
const { BizError } = require('../lib/error');
const { userVO } = require('../lib/vo');

route('GET', '/user/profile', async ({ token }) => {
  const user = await requireUser(token);
  return userVO(user);
});

const LEDGER_TYPES = {
  1: '课时充值',
  2: '预约扣减',
  3: '取消退还',
  4: '违约核销',
  5: '后台调整',
  6: '课时过期',
};

route('GET', '/user/hours/ledger', async ({ data, token }) => {
  const user = await requireUser(token);
  const page = Math.max(1, Number(data.page) || 1);
  const size = Math.min(50, Math.max(1, Number(data.size) || 20));

  const res = await col('hour_ledger').where({ userId: user._id }).limit(200).get().catch(() => ({ data: [] }));
  const all = (res.data || []).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const slice = all.slice((page - 1) * size, page * size);

  return {
    balance: user.remainingHours || 0,
    total: all.length,
    page,
    size,
    hasMore: page * size < all.length,
    list: slice.map((l) => ({
      id: l._id,
      typeText: LEDGER_TYPES[l.changeType] || '课时变动',
      changeHours: l.changeHours,
      balanceAfter: l.balanceAfter,
      remark: l.remark || '',
      createdAt: l.createdAt,
    })),
  };
});

route('PUT', '/user/profile', async ({ data, token }) => {
  const user = await requireUser(token);
  const patch = { updatedAt: new Date() };
  if (typeof data.nickname === 'string') patch.nickname = data.nickname.slice(0, 32);
  if (typeof data.avatarUrl === 'string') patch.avatarUrl = data.avatarUrl;
  if (!patch.nickname && !patch.avatarUrl) throw new BizError(4001, '没有需要更新的内容');
  await col('user').doc(user._id).update({ data: patch });
  return userVO(Object.assign({}, user, patch));
});
