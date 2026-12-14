const cloud = require('wx-server-sdk');
const { route } = require('../router');
const { col, _ } = require('../lib/db');
const { BizError } = require('../lib/error');
const { requireAdmin, requirePerm } = require('../lib/admin');
const { decrypt } = require('../lib/phone');

function pad(n) {
  return n < 10 ? '0' + n : String(n);
}

function todayCST() {
  const d = new Date(Date.now() + 8 * 3600 * 1000);
  return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
}

function at(dateStr, timeStr) {
  return new Date(dateStr + 'T' + timeStr + ':00+08:00');
}

function timeText(start, end) {
  const s = new Date(start);
  const e = new Date(end);
  const f = (d) => pad((d.getUTCHours() + 8) % 24) + ':' + pad(d.getUTCMinutes());
  return f(s) + '-' + f(e);
}

async function getCourseOrThrow(id) {
  let res;
  try {
    res = await col('course').doc(id).get();
  } catch (e) {
    res = null;
  }
  if (!res || !res.data) throw new BizError(2001, '课程不存在');
  return res.data;
}

/**
 * 今日概览
 */
route('GET', '/admin/stats/today', async ({ token }) => {
  await requireAdmin(token);
  const date = todayCST();
  const [courseRes, bookingRes] = await Promise.all([
    col('course').where({ courseDate: date }).limit(100).get().catch(() => ({ data: [] })),
    col('booking').where({ courseDate: date }).limit(200).get().catch(() => ({ data: [] })),
  ]);

  const courses = courseRes.data || [];
  const bookings = bookingRes.data || [];
  const fullCourses = courses.filter((c) => (c.bookedCount || 0) >= (c.capacity || 0)).length;

  return {
    date,
    courseCount: courses.length,
    bookingCount: bookings.filter((b) => b.status === 1 || b.status === 3).length,
    checkedIn: bookings.filter((b) => b.status === 3).length,
    noShow: bookings.filter((b) => b.status === 4).length,
    fullCourses,
  };
});

/**
 * 排课列表
 */
route('GET', '/admin/courses', async ({ data, token }) => {
  await requireAdmin(token);
  const date = data.date || todayCST();

  const [courseRes, teacherRes] = await Promise.all([
    col('course').where({ courseDate: date }).limit(100).get().catch(() => ({ data: [] })),
    col('teacher').where({ status: 1 }).limit(50).get().catch(() => ({ data: [] })),
  ]);

  const tmap = {};
  (teacherRes.data || []).forEach((t) => {
    tmap[t._id] = t;
  });

  const list = (courseRes.data || [])
    .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime())
    .map((c) => ({
      id: c._id,
      title: c.title,
      courseDate: c.courseDate,
      timeText: c.timeText || timeText(c.startAt, c.endAt),
      startAt: c.startAt,
      endAt: c.endAt,
      teacherId: c.teacherId,
      teacherName: (tmap[c.teacherId] || {}).name || '',
      room: c.room || '',
      capacity: c.capacity || 0,
      bookedCount: c.bookedCount || 0,
      consumedHours: c.consumedHours || 1,
      bookingClosed: !!c.bookingClosed,
      status: c.status,
      language: c.language || '中文',
    }));

  return { date, total: list.length, list };
});

function validate(body) {
  const date = body.courseDate;
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new BizError(4001, '请选择课程日期');
  if (date < todayCST()) throw new BizError(4001, '不能排过去的课程');
  if (!body.startTime || !body.endTime) throw new BizError(4001, '请选择起止时间');
  if (body.startTime >= body.endTime) throw new BizError(4001, '结束时间必须晚于开始时间');
  if (!body.teacherId) throw new BizError(4001, '请选择授课老师');
  if (!body.title || !body.title.trim()) throw new BizError(4001, '请填写课程名称');

  const TYPE_SET = ['group', 'private', 'space'];
  const courseTypeId = TYPE_SET.indexOf(body.courseTypeId) >= 0 ? body.courseTypeId : 'group';

  const capacity = Number(body.capacity);
  if (!capacity || capacity < 1 || capacity > 50) throw new BizError(4001, '容量需在 1-50 之间');

  const hours = Number(body.consumedHours);
  if (!hours || hours < 1 || hours > 5) throw new BizError(4001, '消耗课时需在 1-5 之间');

  return {
    courseTypeId,
    courseDate: date,
    startAt: at(date, body.startTime),
    endAt: at(date, body.endTime),
    timeText: body.startTime + '-' + body.endTime,
    durationMinutes: Math.round((at(date, body.endTime) - at(date, body.startTime)) / 60000),
    teacherId: body.teacherId,
    title: body.title.trim(),
    room: (body.room || '').trim(),
    capacity,
    consumedHours: hours,
    language: body.language || '中文',
    bookingClosed: !!body.bookingClosed,
  };
}

async function assertNoConflict(payload, excludeId) {
  const teacherRes = await col('teacher').doc(payload.teacherId).get().catch(() => null);
  if (!teacherRes || !teacherRes.data) throw new BizError(4001, '授课老师不存在');
  if (teacherRes.data.status !== 1) throw new BizError(4001, '该老师已停用');

  const res = await col('course')
    .where({ courseDate: payload.courseDate, teacherId: payload.teacherId })
    .limit(50)
    .get()
    .catch(() => ({ data: [] }));

  const s = new Date(payload.startAt).getTime();
  const e = new Date(payload.endAt).getTime();
  const conflict = (res.data || []).find((c) => {
    if (excludeId && c._id === excludeId) return false;
    if (c.status === 2) return false;
    const cs = new Date(c.startAt).getTime();
    const ce = new Date(c.endAt).getTime();
    return s < ce && e > cs;
  });
  if (conflict) throw new BizError(4002, '该老师在此时段已有课程');
}

route('POST', '/admin/courses', async ({ data, token }) => {
  const admin = await requireAdmin(token);
  requirePerm(admin, 'course');
  const payload = validate(data);
  await assertNoConflict(payload, null);

  const now = new Date();
  const added = await col('course').add({
    data: {
      ...payload,
      courseTypeId: data.courseTypeId || 'group',
      bookedCount: 0,
      status: 1,
      createdBy: admin._id,
      createdAt: now,
      updatedAt: now,
    },
  });

  await col('admin_operation_log').add({
    data: {
      adminId: admin._id,
      action: 'course.create',
      targetType: 'course',
      targetId: added._id,
      beforeJson: null,
      afterJson: payload,
      createdAt: now,
    },
  }).catch(() => {});

  return { id: added._id };
});

route('PUT', '/admin/courses/:id', async ({ data, params, token }) => {
  const admin = await requireAdmin(token);
  requirePerm(admin, 'course');
  const course = await getCourseOrThrow(params.id);
  if (new Date(course.startAt).getTime() <= Date.now()) {
    throw new BizError(2003, '课程已开始，不能修改');
  }

  const payload = validate(data);
  if (new Date(payload.startAt).getTime() <= Date.now()) {
    throw new BizError(4002, '开始时间不能早于现在');
  }

  const bookedCount = course.bookedCount || 0;
  if (payload.capacity < bookedCount) {
    throw new BizError(4003, '容量不能小于已预约人数（' + bookedCount + '）');
  }
  await assertNoConflict(payload, params.id);

  const now = new Date();
  await col('course').doc(params.id).update({ data: { ...payload, updatedAt: now } });

  // 时间或日期变化时，同步已有预约的快照字段
  const timeChanged =
    new Date(course.startAt).getTime() !== new Date(payload.startAt).getTime() ||
    new Date(course.endAt).getTime() !== new Date(payload.endAt).getTime() ||
    course.courseDate !== payload.courseDate;

  if (timeChanged) {
    await col('booking')
      .where({ courseId: params.id, status: 1 })
      .update({
        data: {
          startAt: payload.startAt,
          endAt: payload.endAt,
          courseDate: payload.courseDate,
          timeText: payload.timeText,
          updatedAt: now,
        },
      })
      .catch(() => {});
  }

  await col('admin_operation_log').add({
    data: {
      adminId: admin._id,
      action: 'course.update',
      targetType: 'course',
      targetId: params.id,
      beforeJson: { title: course.title, startAt: course.startAt, endAt: course.endAt, capacity: course.capacity },
      afterJson: payload,
      createdAt: now,
    },
  }).catch(() => {});

  return { id: params.id };
});

/**
 * 删除课程：未开始才允许；已约用户全额退课时，不计取消次数
 */
route('DELETE', '/admin/courses/:id', async ({ params, token }) => {
  const admin = await requireAdmin(token);
  requirePerm(admin, 'course');
  const course = await getCourseOrThrow(params.id);

  if (Date.now() >= new Date(course.startAt).getTime()) {
    throw new BizError(2003, '课程已开始，不能删除');
  }

  const res = await col('booking').where({ courseId: params.id, status: 1 }).limit(100).get().catch(() => ({ data: [] }));
  const active = res.data || [];
  const now = new Date();

  for (let i = 0; i < active.length; i++) {
    const b = active[i];
    const upd = await col('booking')
      .where({ _id: b._id, status: 1 })
      .update({ data: { status: 5, cancelledAt: now, cancelBy: 2, cancelReason: '商家取消课程', updatedAt: now } });
    if (!upd.stats || upd.stats.updated !== 1) continue;

    await col('user').doc(b.userId).update({ data: { remainingHours: _.inc(b.hoursConsumed) } }).catch(() => {});
    await col('booking_lock').doc(b.userId + '_' + b.courseId).remove().catch(() => {});

    const fresh = await col('user').doc(b.userId).get().catch(() => null);
    const after = fresh && fresh.data ? fresh.data.remainingHours : 0;
    await col('hour_ledger').add({
      data: {
        userId: b.userId,
        changeType: 3,
        changeHours: b.hoursConsumed,
        balanceBefore: after - b.hoursConsumed,
        balanceAfter: after,
        bizType: 'course_delete',
        bizId: params.id,
        remark: '门店取消课程，课时退回',
        operatorType: 2,
        operatorId: admin._id,
        createdAt: now,
      },
    }).catch(() => {});

    await col('notification').add({
      data: {
        userId: b.userId,
        type: 4,
        title: '课程取消',
        content: '你预约的「' + course.title + '」（' + (course.timeText || '') + '）因门店原因取消，课时已退回。',
        relatedType: 'booking',
        relatedId: b._id,
        channel: 1,
        sendStatus: 1,
        readAt: null,
        createdAt: now,
      },
    }).catch(() => {});
  }

  await col('course').doc(params.id).remove();

  await col('admin_operation_log').add({
    data: {
      adminId: admin._id,
      action: 'course.delete',
      targetType: 'course',
      targetId: params.id,
      beforeJson: { title: course.title, startAt: course.startAt, cancelledBookings: active.length },
      afterJson: null,
      createdAt: now,
    },
  }).catch(() => {});

  return { cancelledBookings: active.length };
});

function hhmm(dateLike) {
  const d = new Date(dateLike);
  return pad((d.getUTCHours() + 8) % 24) + ':' + pad(d.getUTCMinutes());
}

route('GET', '/admin/courses/:id', async ({ params, token }) => {
  await requireAdmin(token);
  const c = await getCourseOrThrow(params.id);
  return {
    id: c._id,
    title: c.title,
    courseDate: c.courseDate,
    startTime: hhmm(c.startAt),
    endTime: hhmm(c.endAt),
    teacherId: c.teacherId,
    room: c.room || '',
    capacity: c.capacity,
    bookedCount: c.bookedCount || 0,
    consumedHours: c.consumedHours || 1,
    bookingClosed: !!c.bookingClosed,
    language: c.language || '中文',
  };
});

/**
 * 发布课程：草稿 → 已发布
 */
route('POST', '/admin/courses/:id/publish', async ({ params, token }) => {
  const admin = await requireAdmin(token);
  requirePerm(admin, 'course');

  const course = await getCourseOrThrow(params.id);
  if (course.status === 2) throw new BizError(2008, '课程已取消，不能发布');
  if (new Date(course.startAt).getTime() <= Date.now()) {
    throw new BizError(2003, '课程已开始，不能发布');
  }

  const now = new Date();
  await col('course').doc(params.id).update({ data: { status: 1, updatedAt: now } });

  await col('admin_operation_log').add({
    data: { adminId: admin._id, action: 'course.publish', targetType: 'course', targetId: params.id, beforeJson: { status: course.status }, afterJson: { status: 1 }, createdAt: now },
  }).catch(() => {});

  return { ok: true };
});

/**
 * 取消课程：保留记录，已约会员全额退课时并收到通知
 */
route('POST', '/admin/courses/:id/cancel', async ({ data, params, token }) => {
  const admin = await requireAdmin(token);
  requirePerm(admin, 'course');

  // 取消原因允许留空，留空时落默认文案
  const reason = String(data.reason || '').trim() || '商家取消课程';

  const course = await getCourseOrThrow(params.id);
  if (course.status === 2) throw new BizError(2008, '课程已取消');
  if (new Date(course.startAt).getTime() <= Date.now()) {
    throw new BizError(2003, '课程已开始，不能取消');
  }

  const now = new Date();
  const res = await col('booking').where({ courseId: params.id, status: 1 }).limit(100).get().catch(() => ({ data: [] }));
  const active = res.data || [];

  for (let i = 0; i < active.length; i++) {
    const b = active[i];
    const upd = await col('booking')
      .where({ _id: b._id, status: 1 })
      .update({ data: { status: 5, cancelledAt: now, cancelBy: 2, cancelReason: reason, updatedAt: now } });
    if (!upd.stats || upd.stats.updated !== 1) continue;

    await col('user').doc(b.userId).update({ data: { remainingHours: _.inc(b.hoursConsumed) } }).catch(() => {});
    await col('booking_lock').doc(b.userId + '_' + b.courseId).remove().catch(() => {});

    const fresh = await col('user').doc(b.userId).get().catch(() => null);
    const after = fresh && fresh.data ? fresh.data.remainingHours : 0;
    await col('hour_ledger').add({
      data: {
        userId: b.userId,
        changeType: 3,
        changeHours: b.hoursConsumed,
        balanceBefore: after - b.hoursConsumed,
        balanceAfter: after,
        bizType: 'course_cancel',
        bizId: params.id,
        remark: '门店取消课程，课时退回',
        operatorType: 2,
        operatorId: admin._id,
        createdAt: now,
      },
    }).catch(() => {});

    await col('notification').add({
      data: {
        userId: b.userId,
        type: 4,
        title: '课程取消',
        content: '你预约的「' + course.title + '」（' + (course.timeText || '') + '）已取消，原因：' + reason + '。课时已退回。',
        relatedType: 'booking',
        relatedId: b._id,
        channel: 1,
        sendStatus: 1,
        readAt: null,
        createdAt: now,
      },
    }).catch(() => {});
  }

  await col('course').doc(params.id).update({
    data: { status: 2, cancelReason: reason, bookedCount: 0, updatedAt: now },
  });

  await col('admin_operation_log').add({
    data: { adminId: admin._id, action: 'course.cancel', targetType: 'course', targetId: params.id, beforeJson: { status: course.status }, afterJson: { status: 2, reason, cancelledBookings: active.length }, createdAt: now },
  }).catch(() => {});

  return { cancelledBookings: active.length };
});

/**
 * 一键生成课表：服务端调用 init 的 only:courses 模式
 */
route('POST', '/admin/seed-courses', async ({ data, token }) => {
  const admin = await requireAdmin(token);
  requirePerm(admin, 'course');

  let res;
  try {
    res = await cloud.callFunction({
      name: 'init',
      data: { only: 'courses', start: Number(data.start) || 0, secret: process.env.INIT_SECRET || '' },
    });
  } catch (e) {
    throw new BizError(5001, '调用 init 失败：' + ((e && e.message) || '未部署 init 云函数'));
  }

  const result = (res && res.result) || {};
  if (result.code !== 0) {
    throw new BizError(5001, result.message || '生成失败');
  }
  return result.data || {};
});

/**
 * 课程预约名单
 */
route('GET', '/admin/courses/:id/bookings', async ({ params, token }) => {
  await requireAdmin(token);
  const course = await getCourseOrThrow(params.id);

  const res = await col('booking').where({ courseId: params.id }).limit(100).get().catch(() => ({ data: [] }));
  const bookings = res.data || [];
  const userIds = bookings.map((b) => b.userId).filter(Boolean);

  let users = [];
  if (userIds.length) {
    const userRes = await col('user').where({ _id: _.in(userIds) }).limit(100).get().catch(() => ({ data: [] }));
    users = userRes.data || [];
  }
  const umap = {};
  users.forEach((u) => {
    umap[u._id] = u;
  });

  const list = bookings
    .sort((a, b) => new Date(a.bookedAt).getTime() - new Date(b.bookedAt).getTime())
    .map((b) => {
      const u = umap[b.userId] || {};
      return {
        id: b._id,
        userId: b.userId,
        nickname: u.nickname || '微信用户',
        avatarUrl: u.avatarUrl || '',
        phoneMasked: u.phoneMasked || '',
        bookedAt: b.bookedAt,
        status: b.status,
        statusText: { 1: '待上课', 2: '已取消', 3: '已上课', 4: '旷课', 5: '商家取消' }[b.status] || '未知',
        checkinAt: b.checkinAt || null,
      };
    });

  return {
    course: {
      id: course._id,
      title: course.title,
      timeText: course.timeText || '',
      capacity: course.capacity,
      bookedCount: course.bookedCount || 0,
    },
    list,
    total: list.length,
  };
});

/**
 * 签到（核销课时）
 */
route('PUT', '/admin/bookings/:id/checkin', async ({ params, token }) => {
  await requireAdmin(token);
  const now = new Date();
  const upd = await col('booking')
    .where({ _id: params.id, status: 1 })
    .update({ data: { status: 3, checkinAt: now, updatedAt: now } });
  if (!upd.stats || upd.stats.updated !== 1) throw new BizError(2008, '该预约不可签到');
  return { ok: true };
});

/**
 * 查看完整手机号（需二次确认，写操作日志）
 */
route('GET', '/admin/members/:id/phone', async ({ params, token }) => {
  const admin = await requireAdmin(token);
  let res;
  try {
    res = await col('user').doc(params.id).get();
  } catch (e) {
    res = null;
  }
  if (!res || !res.data) throw new BizError(2001, '用户不存在');

  const phone = decrypt(res.data.phoneEnc || '');
  if (!phone) throw new BizError(4004, '该用户未授权手机号');

  await col('admin_operation_log').add({
    data: {
      adminId: admin._id,
      action: 'member.view_phone',
      targetType: 'user',
      targetId: params.id,
      beforeJson: null,
      afterJson: null,
      createdAt: new Date(),
    },
  }).catch(() => {});

  return { phone };
});
