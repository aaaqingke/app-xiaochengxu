const { route, dispatch } = require('../router');
const { col } = require('../lib/db');
const { sign } = require('../lib/token');
const { BizError } = require('../lib/error');

const TITLE = 'SMOKE 测试课';
const HOUR = 3600 * 1000;

function pad(n) {
  return n < 10 ? '0' + n : String(n);
}

function fmtTime(d) {
  const x = new Date(d.getTime() + 8 * HOUR);
  return pad(x.getUTCHours()) + ':' + pad(x.getUTCMinutes());
}

function dateOf(d) {
  const x = new Date(d.getTime() + 8 * HOUR);
  return x.getUTCFullYear() + '-' + pad(x.getUTCMonth() + 1) + '-' + pad(x.getUTCDate());
}

function currentYM() {
  return dateOf(new Date()).slice(0, 7);
}

async function getCourse(id) {
  try {
    const res = await col('course').doc(id).get();
    return res.data;
  } catch (e) {
    return null;
  }
}

async function getUser(id) {
  try {
    const res = await col('user').doc(id).get();
    return res.data;
  } catch (e) {
    return null;
  }
}

/** 同进程调用业务路由，避免云函数互调的超时与计费 */
async function callApi(path, method, data, token) {
  try {
    const result = await dispatch({ path, method, data, token }, { openid: 'smoke' });
    return { code: 0, data: result };
  } catch (e) {
    if (e && e.code) return { code: e.code, message: e.message };
    return { code: 5001, message: (e && e.message) || 'unknown error' };
  }
}

async function createCourse(id, offsetHours, capacity) {
  const start = new Date(Date.now() + offsetHours * HOUR);
  const end = new Date(start.getTime() + HOUR);
  await col('course').doc(id).set({
    data: {
      courseDate: dateOf(start),
      startAt: start,
      endAt: end,
      timeText: fmtTime(start) + '-' + fmtTime(end),
      durationMinutes: 60,
      teacherId: 't_limi',
      courseTypeId: 'group',
      title: TITLE,
      room: '冒烟测试',
      capacity,
      bookedCount: 0,
      consumedHours: 1,
      language: '中文',
      bookingClosed: false,
      status: 1,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  });
  return { id, start, end };
}

async function createUser(id, hours) {
  const now = new Date();
  await col('user').doc(id).set({
    data: {
      openid: id,
      nickname: '冒烟测试',
      avatarUrl: '',
      phoneEnc: '',
      phoneHash: '',
      phoneMasked: '000****0000',
      memberLevelId: 1,
      remainingHours: hours,
      totalHours: hours,
      status: 1,
      phoneAuthAt: now,
      lastLoginAt: now,
      createdAt: now,
      updatedAt: now,
    },
  });
  return sign({ uid: id });
}

async function dropCourse(courseId) {
  await col('booking').where({ courseId }).remove().catch(() => {});
  await col('booking_lock').where({ courseId }).remove().catch(() => {});
  await col('course').doc(courseId).remove().catch(() => {});
}

async function dropUser(userId) {
  await col('booking').where({ userId }).remove().catch(() => {});
  await col('booking_lock').where({ userId }).remove().catch(() => {});
  await col('hour_ledger').where({ userId }).remove().catch(() => {});
  await col('cancel_record').where({ userId }).remove().catch(() => {});
  await col('violation_record').where({ userId }).remove().catch(() => {});
  await col('cancel_quota').doc(userId + '_' + currentYM()).remove().catch(() => {});
  await col('user').doc(userId).remove().catch(() => {});
}

/** 清掉历史遗留的冒烟数据，保证可重复执行 */
async function preClean() {
  const courses = await col('course').where({ title: TITLE }).limit(100).get().catch(() => ({ data: [] }));
  for (const c of courses.data || []) await dropCourse(c._id);

  const users = await col('user').where({ nickname: '冒烟测试' }).limit(100).get().catch(() => ({ data: [] }));
  for (const u of users.data || []) await dropUser(u._id);
}

async function runSmoke() {
  const startedAt = Date.now();
  const results = [];
  const check = (name, pass, detail) => results.push({ name, pass: !!pass, detail: detail || '' });

  const ts = String(Date.now());
  const uid1 = 'smoke_u1_' + ts;
  const uid2 = 'smoke_u2_' + ts;
  const courseIds = [];

  await preClean();

  let token1 = '';
  let token2 = '';

  try {
    token1 = await createUser(uid1, 3);
    token2 = await createUser(uid2, 3);

    const c1 = await createCourse('smoke_c1_' + ts, 3, 2);
    const c2 = await createCourse('smoke_c2_' + ts, 4, 2);
    const c3 = await createCourse('smoke_c3_' + ts, 0.5, 2);
    const c4 = await createCourse('smoke_c4_' + ts, 3, 2);
    const c5 = await createCourse('smoke_c5_' + ts, 3, 1);
    courseIds.push(c1.id, c2.id, c3.id, c4.id, c5.id);

    // S1 预约成功
    const b1 = await callApi('/bookings', 'POST', { courseId: c1.id, idempotencyKey: 's1_' + ts }, token1);
    const c1After = await getCourse(c1.id);
    const u1After = await getUser(uid1);
    check(
      'S1 预约成功：名额 +1、课时 -1',
      b1.code === 0 && c1After.bookedCount === 1 && u1After.remainingHours === 2,
      'code=' + b1.code + ' booked=' + c1After.bookedCount + ' hours=' + u1After.remainingHours
    );

    // S2 重复预约
    const b2 = await callApi('/bookings', 'POST', { courseId: c1.id, idempotencyKey: 's2_' + ts }, token1);
    const c1Again = await getCourse(c1.id);
    check(
      'S2 重复预约被拒，名额不叠加',
      b2.code === 2004 && c1Again.bookedCount === 1,
      'code=' + b2.code + ' booked=' + c1Again.bookedCount
    );

    // S3 取消成功
    const cancel1 = await callApi('/bookings/' + b1.data.id + '/cancel', 'POST', {}, token1);
    const c1Final = await getCourse(c1.id);
    const u1Final = await getUser(uid1);
    check(
      'S3 取消成功：课时 +1、名额释放、额度 1/1',
      cancel1.code === 0 &&
        cancel1.data.refundedHours === 1 &&
        c1Final.bookedCount === 0 &&
        u1Final.remainingHours === 3 &&
        cancel1.data.quota.used === 1,
      'code=' + cancel1.code + ' refund=' + (cancel1.data && cancel1.data.refundedHours) + ' hours=' + u1Final.remainingHours
    );

    // S4 本月第二次取消
    const b4 = await callApi('/bookings', 'POST', { courseId: c2.id, idempotencyKey: 's4_' + ts }, token1);
    const cancel4 = await callApi('/bookings/' + b4.data.id + '/cancel', 'POST', {}, token1);
    check('S4 本月第二次取消被拒绝（2007）', cancel4.code === 2007, 'code=' + cancel4.code);

    // S5 2 小时内不可取消
    const b5 = await callApi('/bookings', 'POST', { courseId: c3.id, idempotencyKey: 's5_' + ts }, token1);
    const cancel5 = await callApi('/bookings/' + b5.data.id + '/cancel', 'POST', {}, token1);
    check('S5 开课前 2 小时内不可取消（2006）', cancel5.code === 2006, 'code=' + cancel5.code);

    // S6 课时不足 + 名额回滚
    await col('user').doc(uid1).update({ data: { remainingHours: 0 } });
    const b6 = await callApi('/bookings', 'POST', { courseId: c4.id, idempotencyKey: 's6_' + ts }, token1);
    const c4After = await getCourse(c4.id);
    check(
      'S6 课时不足被拒且名额回滚为 0',
      b6.code === 2005 && c4After.bookedCount === 0,
      'code=' + b6.code + ' booked=' + c4After.bookedCount
    );

    // S7 并发抢最后 1 个名额
    await col('user').doc(uid1).update({ data: { remainingHours: 3 } });
    await col('user').doc(uid2).update({ data: { remainingHours: 3 } });
    const pair = await Promise.all([
      callApi('/bookings', 'POST', { courseId: c5.id, idempotencyKey: 's7a_' + ts }, token1),
      callApi('/bookings', 'POST', { courseId: c5.id, idempotencyKey: 's7b_' + ts }, token2),
    ]);
    const c5After = await getCourse(c5.id);
    const successCount = pair.filter((r) => r.code === 0).length;
    check(
      'S7 并发抢位只成功 1 单，不超卖',
      successCount === 1 && c5After.bookedCount === 1,
      'codes=' + pair.map((r) => r.code).join('/') + ' booked=' + c5After.bookedCount
    );
  } catch (e) {
    check('执行异常', false, (e && e.message) || String(e));
  } finally {
    for (const id of courseIds) await dropCourse(id);
    await dropUser(uid1);
    await dropUser(uid2);
    await preClean();
  }

  const passed = results.filter((r) => r.pass).length;
  const failed = results.length - passed;

  return {
    ok: failed === 0,
    summary: passed + '/' + results.length + ' 通过',
    passed,
    failed,
    durationMs: Date.now() - startedAt,
    results,
  };
}

/**
 * 冒烟测试入口：POST /admin/smoke  { run: true, secret?: string }
 * 会创建 smoke_ 前缀的临时数据，执行完自动删除
 */
route('POST', '/admin/smoke', async ({ data }) => {
  const secret = process.env.SMOKE_SECRET;
  if (secret && data.secret !== secret) throw new BizError(3003, '无权限执行冒烟测试');
  if (!data.run) throw new BizError(4001, '请传 { "run": true } 以确认执行');
  return runSmoke();
});
