const cloud = require('wx-server-sdk');
const { route } = require('../router');
const { col } = require('../lib/db');
const { sign } = require('../lib/token');
const { BizError } = require('../lib/error');
const { encrypt, mask, hash } = require('../lib/phone');
const { requireUser } = require('../lib/auth');
const { userVO } = require('../lib/vo');

async function readRules() {
  try {
    const res = await col('sys_config').doc('rules').get();
    if (res && res.data && res.data.value) return res.data.value;
  } catch (e) {}
  return {};
}

/**
 * 静默登录：不触发任何授权弹窗
 * 云函数可直接拿到 OPENID，无需 code2Session
 */
route('POST', '/auth/login', async ({ ctx }) => {
  const openid = ctx.openid;
  if (!openid) throw new BizError(1001, '无法获取用户身份，请在小程序内打开');

  const res = await col('user').where({ openid }).limit(1).get();
  let user = res.data && res.data[0];
  let isNewUser = false;
  const now = new Date();

  if (!user) {
    isNewUser = true;
    const rules = await readRules();
    const gift = Math.max(0, Number(rules.newUserGiftHours || 0));
    const doc = {
      openid,
      unionid: '',
      nickname: '',
      avatarUrl: '',
      phoneEnc: '',
      phoneHash: '',
      phoneMasked: '',
      memberLevelId: 1,
      remainingHours: gift,
      totalHours: gift,
      totalDays: 0,
      totalTimes: 0,
      month: { times: 0, days: 0, duration: 0 },
      status: 1,
      phoneAuthAt: null,
      lastLoginAt: now,
      createdAt: now,
      updatedAt: now,
    };
    const added = await col('user').add({ data: doc });
    user = Object.assign({ _id: added._id }, doc);

    if (gift > 0) {
      await col('hour_ledger')
        .add({
          data: {
            userId: user._id,
            changeType: 1,
            changeHours: gift,
            balanceBefore: 0,
            balanceAfter: gift,
            bizType: 'system',
            bizId: '',
            remark: '新用户体验课时',
            operatorType: 3,
            operatorId: '',
            createdAt: now,
          },
        })
        .catch(() => {});
    }
  } else {
    await col('user').doc(user._id).update({ data: { lastLoginAt: now } });
  }

  return {
    token: sign({ uid: user._id }),
    expiresIn: 7 * 24 * 3600,
    isNewUser,
    user: userVO(user),
  };
});

/**
 * 手机号授权：code 来自 button open-type="getPhoneNumber"
 */
route('POST', '/auth/phone', async ({ data, token }) => {
  const user = await requireUser(token);
  if (!data.code) throw new BizError(1002, '缺少手机号授权凭证');

  let phoneInfo = null;
  try {
    const res = await cloud.openapi.phonenumber.getPhoneNumber({ code: data.code });
    phoneInfo = res.phoneInfo || res.phone_info || null;
  } catch (e) {
    console.error('[auth/phone] openapi error', e);
    throw new BizError(1002, '手机号授权失败，请重试');
  }

  const phone = phoneInfo && (phoneInfo.purePhoneNumber || phoneInfo.phoneNumber);
  if (!phone) throw new BizError(1002, '未获取到手机号');

  const now = new Date();
  await col('user').doc(user._id).update({
    data: {
      phoneEnc: encrypt(phone),
      phoneHash: hash(phone),
      phoneMasked: mask(phone),
      phoneAuthAt: now,
      updatedAt: now,
    },
  });

  return { phoneMasked: mask(phone) };
});
