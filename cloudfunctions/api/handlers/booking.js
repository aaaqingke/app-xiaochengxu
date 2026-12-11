const { route } = require('../router');
const { col, _ } = require('../lib/db');
const { requireUser } = require('../lib/auth');
const { BizError } = require('../lib/error');

const HOUR = 3600 * 1000;

function pad(n) {
  return n < 10 ? '0' + n : String(n);
}

function bookingNo() {
  const d = new Date(Date.now() + 8 * 3600 * 1000);
  return (
    'BK' +
    d.getUTCFullYear() +
    pad(d.getUTCMonth() + 1) +
    pad(d.getUTCDate()) +
    String(Date.now()).slice(-6) +
    Math.floor(Math.random() * 90 + 10)
  );
}

function yearMonth(dateLike) {
  const d = new Date(new Date(dateLike || Date.now()).getTime() + 8 * HOUR);
  return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1);
}

async function readRules() {
  try {
    const res = await col('sys_config').doc('rules').get();
    if (res && res.data && res.data.value) return res.data.value;
  } catch (e) {}
  return {};
}

function toVO(b) {
  const statusText = { 1: '待上课', 2: '已取消', 3: '已完成', 4: '旷课', 5: '商家取消' }[b.status] || '未知';
  return {
    id: b._id,
    bookingNo: b.bookingNo,
    status: b.status,
    statusText,
    courseId: b.courseId,
    courseTitle: b.courseTitle,
    courseDate: b.courseDate,
    timeText: b.timeText,
    startAt: b.startAt,
    endAt: b.endAt,
    teacherName: b.teacherName,
    teacherAvatar: b.teacherAvatar || '',
    teacherInitial: (b.teacherName || '').slice(0, 1).toUpperCase(),
    hoursConsumed: b.hoursConsumed,
    hoursRefunded: b.hoursRefunded || 0,
    bookedAt: b.bookedAt,
    cancelledAt: b.cancelledAt || null,
    canCancel: false,
    cancelBlock: '',
  };
}

/** 给预约单附加「能否取消 / 不能取消的原因」 */
function applyCancelState(vo, b, quota, deadlineHours, now) {
  if (b.status !== 1) return vo;
  const deadline = new Date(b.startAt).getTime() - deadlineHours * HOUR;
  if (now > deadline) {
    vo.cancelBlock = '开课前 ' + deadlineHours + ' 小时内不可取消';
  } else if (quota.remaining <= 0) {
    vo.cancelBlock = '本月取消次数已用完';
  } else {
    vo.canCancel = true;
  }
  return vo;
}

/** 当前用户本月取消额度 */
async function getQuota(userId, limit) {
  const id = userId + '_' + yearMonth();
  let used = 0;
  try {
    const res = await col('cancel_quota').doc(id).get();
    if (res && res.data) used = res.data.count || 0;
  } catch (e) {}
  return { used, limit, remaining: Math.max(0, limit - used) };
}

/**
 * 原子占用一次取消额度
 * 固定 _id = userId_yearMonth：并发下第二次 add 必然失败，从而无法绕过上限
 */
async function occupyQuota(userId, limit) {
  const ym = yearMonth();
  const id = userId + '_' + ym;

  try {
    await col('cancel_quota').add({ data: { _id: id, userId, yearMonth: ym, count: 1, updatedAt: new Date() } });
    return { ok: true, used: 1, limit, remaining: Math.max(0, limit - 1) };
  } catch (e) {
    const res = await col('cancel_quota')
      .where({ _id: id, count: _.lt(limit) })
      .update({ data: { count: _.inc(1), updatedAt: new Date() } });
    if (!res.stats || res.stats.updated !== 1) {
      const cur = await getQuota(userId, limit);
      return { ok: false, used: cur.used, limit, remaining: 0 };
    }
    const cur = await getQuota(userId, limit);
    return { ok: true, used: cur.used, limit, remaining: cur.remaining };
  }
}

async function releaseQuota(userId, limit) {
  const id = userId + '_' + yearMonth();
  const res = await col('cancel_quota')
    .where({ _id: id, count: _.gt(0) })
    .update({ data: { count: _.inc(-1), updatedAt: new Date() } })
    .catch(() => null);
  return !!res;
}

async function rollbackBooking(courseId, userId, cost) {
  await col('course')
    .doc(courseId)
    .update({ data: { bookedCount: _.inc(-1) } })
    .catch(() => {});
  await col('user')
    .doc(userId)
    .update({ data: { remainingHours: _.inc(cost) } })
    .catch(() => {});
}

/**
 * 预约：抢名额 → 扣课时 → 抢唯一锁 → 建单 → 记流水
 */
route('POST', '/bookings', async ({ data, token }) => {
  const user = await requireUser(token);
  const rules = await readRules();

  // 生产环境必须为 true；本地无正式 AppID 时可临时置 false 联调
  if (rules.requirePhoneForBooking !== false && !user.phoneAuthAt) {
    throw new BizError(1002, '预约前请先授权手机号');
  }
  if (!data.courseId) throw new BizError(2001, '缺少课程参数');

  // 幂等：同一把钥匙只产生一单
  if (data.idempotencyKey) {
    const dup = await col('booking')
      .where({ userId: user._id, idempotencyKey: data.idempotencyKey })
      .limit(1)
      .get()
      .catch(() => ({ data: [] }));
    if (dup.data && dup.data[0]) return toVO(dup.data[0]);
  }

  let courseRes;
  try {
    courseRes = await col('course').doc(data.courseId).get();
  } catch (e) {
    throw new BizError(2001, '课程不存在或已下架');
  }
  const course = courseRes && courseRes.data;
  if (!course || course.status !== 1) throw new BizError(2001, '课程不存在或已下架');

  const now = new Date();
  if (now >= new Date(course.startAt)) throw new BizError(2003, '课程已开始，无法预约');
  if (course.bookingClosed) throw new BizError(2003, '该课程已停止预约');

  const statusRes = await col('sys_config').doc('shop_status').get().catch(() => null);
  const shopStatus = (statusRes && statusRes.data && statusRes.data.value) || { open: true };
  if (shopStatus.open === false) {
    throw new BizError(2010, '门店暂停营业，暂时无法预约');
  }

  const cost = course.consumedHours || 1;

  // 1) 抢名额
  const capRes = await col('course')
    .where({ _id: course._id, bookedCount: _.lt(course.capacity) })
    .update({ data: { bookedCount: _.inc(1), updatedAt: now } });
  if (!capRes.stats || capRes.stats.updated !== 1) {
    throw new BizError(2002, '手慢了，这节课刚被约满');
  }

  // 2) 扣课时
  const hourRes = await col('user')
    .where({ _id: user._id, remainingHours: _.gte(cost) })
    .update({ data: { remainingHours: _.inc(-cost), updatedAt: now } });
  if (!hourRes.stats || hourRes.stats.updated !== 1) {
    await rollbackBooking(course._id, user._id, 0);
    throw new BizError(2005, '课时不足，请联系门店充值');
  }

  // 3) 抢锁
  const lockId = user._id + '_' + course._id;
  try {
    await col('booking_lock').add({
      data: { _id: lockId, userId: user._id, courseId: course._id, createdAt: now },
    });
  } catch (e) {
    await rollbackBooking(course._id, user._id, cost);
    throw new BizError(2004, '你已预约过该课程');
  }

  // 4) 建单
  const teacherRes = await col('teacher').doc(course.teacherId).get().catch(() => null);
  const teacher = (teacherRes && teacherRes.data) || {};
  const doc = {
    bookingNo: bookingNo(),
    userId: user._id,
    courseId: course._id,
    courseDate: course.courseDate,
    courseTitle: course.title,
    startAt: course.startAt,
    endAt: course.endAt,
    timeText: course.timeText || '',
    teacherId: course.teacherId,
    teacherName: teacher.name || '',
    userOpenid: user.openid || '',
    teacherAvatar: teacher.avatarUrl || '',
    status: 1,
    hoursConsumed: cost,
    hoursRefunded: 0,
    bookedAt: now,
    cancelledAt: null,
    cancelBy: 0,
    cancelReason: '',
    checkinAt: null,
    idempotencyKey: data.idempotencyKey || '',
    createdAt: now,
    updatedAt: now,
  };

  let added;
  try {
    added = await col('booking').add({ data: doc });
  } catch (e) {
    await col('booking_lock').doc(lockId).remove().catch(() => {});
    await rollbackBooking(course._id, user._id, cost);
    throw new BizError(5001, '预约失败，请重试');
  }

  await col('booking_lock').doc(lockId).update({ data: { bookingId: added._id } }).catch(() => {});

  // 5) 流水
  const fresh = await col('user').doc(user._id).get().catch(() => null);
  const balanceAfter = fresh && fresh.data ? fresh.data.remainingHours : 0;
  await col('hour_ledger')
    .add({
      data: {
        userId: user._id,
        changeType: 2,
        changeHours: -cost,
        balanceBefore: balanceAfter + cost,
        balanceAfter,
        bizType: 'booking',
        bizId: added._id,
        remark: '预约 ' + course.courseDate + ' ' + (course.timeText || ''),
        operatorType: 1,
        operatorId: user._id,
        createdAt: now,
      },
    })
    .catch(() => {});

  return toVO(Object.assign({ _id: added._id }, doc));
});

/**
 * 我的预约列表：附带取消资格与本月额度
 */
route('GET', '/bookings', async ({ data, token }) => {
  const user = await requireUser(token);
  const rules = await readRules();
  const limit = Number(rules.monthlyCancelLimit || 1);
  const deadlineHours = Number(rules.cancelDeadlineHours || 2);

  const where = { userId: user._id };
  if (data.status === 'upcoming') where.status = 1;
  if (data.status === 'completed') where.status = _.in([3, 4]);
  if (data.status === 'cancelled') where.status = _.in([2, 5]);

  const [res, quota] = await Promise.all([
    col('booking').where(where).limit(100).get().catch(() => ({ data: [] })),
    getQuota(user._id, limit),
  ]);

  const now = Date.now();
  const list = (res.data || [])
    .sort((a, b) => new Date(b.startAt).getTime() - new Date(a.startAt).getTime())
    .map((b) => applyCancelState(toVO(b), b, quota, deadlineHours, now));

  return { list, total: list.length, quota, rules: { cancelDeadlineHours: deadlineHours, monthlyCancelLimit: limit } };
});

route('GET', '/bookings/:id', async ({ params, token }) => {
  const user = await requireUser(token);
  const rules = await readRules();
  const limit = Number(rules.monthlyCancelLimit || 1);
  const deadlineHours = Number(rules.cancelDeadlineHours || 2);

  let res;
  try {
    res = await col('booking').doc(params.id).get();
  } catch (e) {
    res = null;
  }
  if (!res || !res.data) throw new BizError(2008, '预约记录不存在');
  if (res.data.userId !== user._id) throw new BizError(3003, '无权查看该预约');

  const booking = res.data;
  const quota = await getQuota(user._id, limit);
  const vo = applyCancelState(toVO(booking), booking, quota, deadlineHours, Date.now());

  vo.quota = quota;
  vo.rules = {
    cancelDeadlineHours: deadlineHours,
    monthlyCancelLimit: limit,
    noShowGraceMinutes: Number(rules.noShowGraceMinutes || 30),
  };
  vo.cancelDeadlineAt = new Date(new Date(booking.startAt).getTime() - deadlineHours * HOUR);
  return vo;
});

/**
 * 取消预约
 * 时间校验 → 原子占额 → 改状态 → 退名额 → 退课时 → 删锁 → 写记录与流水
 */
route('POST', '/bookings/:id/cancel', async ({ params, token }) => {
  const user = await requireUser(token);
  const rules = await readRules();
  const limit = Number(rules.monthlyCancelLimit || 1);
  const deadlineHours = Number(rules.cancelDeadlineHours || 2);

  let bres;
  try {
    bres = await col('booking').doc(params.id).get();
  } catch (e) {
    bres = null;
  }
  if (!bres || !bres.data) throw new BizError(2008, '预约记录不存在');
  const booking = bres.data;
  if (booking.userId !== user._id) throw new BizError(3003, '无权操作该预约');
  if (booking.status !== 1) throw new BizError(2008, '该预约当前不可取消');

  let cres;
  try {
    cres = await col('course').doc(booking.courseId).get();
  } catch (e) {
    cres = null;
  }
  const course = cres && cres.data;

  const startAt = course ? new Date(course.startAt).getTime() : new Date(booking.startAt).getTime();
  if (Date.now() > startAt - deadlineHours * HOUR) {
    throw new BizError(2006, '开课前 ' + deadlineHours + ' 小时内不可取消');
  }

  const quota = await occupyQuota(user._id, limit);
  if (!quota.ok) {
    throw new BizError(2007, '本月取消次数已用完');
  }

  const now = new Date();
  const upd = await col('booking')
    .where({ _id: booking._id, status: 1 })
    .update({
      data: {
        status: 2,
        cancelledAt: now,
        cancelBy: 1,
        cancelReason: '用户取消',
        hoursRefunded: booking.hoursConsumed,
        updatedAt: now,
      },
    });

  if (!upd.stats || upd.stats.updated !== 1) {
    await releaseQuota(user._id, limit);
    throw new BizError(2008, '该预约已被处理');
  }

  await col('course')
    .where({ _id: booking.courseId, bookedCount: _.gt(0) })
    .update({ data: { bookedCount: _.inc(-1), updatedAt: now } })
    .catch(() => {});

  await col('user')
    .doc(user._id)
    .update({ data: { remainingHours: _.inc(booking.hoursConsumed), updatedAt: now } })
    .catch(() => {});

  await col('booking_lock').doc(user._id + '_' + booking.courseId).remove().catch(() => {});

  await col('cancel_record')
    .add({
      data: {
        userId: user._id,
        bookingId: booking._id,
        courseId: booking.courseId,
        yearMonth: yearMonth(now),
        cancelledAt: now,
        counted: 1,
        source: 1,
        createdAt: now,
      },
    })
    .catch(() => {});

  const fresh = await col('user').doc(user._id).get().catch(() => null);
  const balanceAfter = fresh && fresh.data ? fresh.data.remainingHours : 0;

  await col('hour_ledger')
    .add({
      data: {
        userId: user._id,
        changeType: 3,
        changeHours: booking.hoursConsumed,
        balanceBefore: balanceAfter - booking.hoursConsumed,
        balanceAfter,
        bizType: 'booking',
        bizId: booking._id,
        remark: '取消预约 ' + booking.courseDate + ' ' + (booking.timeText || ''),
        operatorType: 1,
        operatorId: user._id,
        createdAt: now,
      },
    })
    .catch(() => {});

  const vo = toVO(Object.assign({}, booking, { status: 2, cancelledAt: now, hoursRefunded: booking.hoursConsumed }));

  return {
    booking: vo,
    refundedHours: booking.hoursConsumed,
    remainingHours: balanceAfter,
    quota,
  };
});
