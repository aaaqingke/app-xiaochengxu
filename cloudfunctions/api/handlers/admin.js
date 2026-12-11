const crypto = require('crypto');
const { route } = require('../router');
const { col, db, _ } = require('../lib/db');
const { sign } = require('../lib/token');
const { BizError } = require('../lib/error');
const { requireAdmin, requirePerm, permissionsOf, maskPhone } = require('../lib/admin');
const { LEVELS } = require('../lib/vo');
const { decrypt: decryptPhone } = require('../lib/phone');

const MAX_FAIL = 5;
const LOCK_MS = 15 * 60 * 1000;

function sha256(text) {
  return crypto.createHash('sha256').update(text).digest('hex');
}

function adminVO(a) {
  return { id: a._id, name: a.name, account: a.account, role: a.role };
}

/** 最近到店时间的人话描述 */
function visitText(at) {
  if (!at) return '从未到店';
  const t = new Date(at).getTime();
  if (!t) return '从未到店';
  const days = Math.floor((Date.now() - t) / 86400000);
  if (days <= 0) return '今天';
  if (days === 1) return '昨天';
  if (days < 30) return days + ' 天前';
  const d = new Date(t + 8 * 3600 * 1000);
  return d.getUTCMonth() + 1 + ' 月 ' + d.getUTCDate() + ' 日';
}

/** 批量取每人最近一次已完成的课 */
async function lastVisits(ids) {
  const map = {};
  if (!ids || !ids.length) return map;
  const res = await col('booking')
    .where({ userId: _.in(ids), status: 3 })
    .limit(500)
    .get()
    .catch(() => ({ data: [] }));
  (res.data || []).forEach((b) => {
    const t = new Date(b.startAt).getTime();
    if (!map[b.userId] || t > map[b.userId].t) {
      map[b.userId] = { t, at: b.startAt, course: b.courseTitle || '' };
    }
  });
  return map;
}

async function readConfigValue(key, fallback) {
  try {
    const r = await col('sys_config').doc(key).get();
    if (r && r.data && r.data.value !== undefined) return r.data.value;
  } catch (e) {}
  return fallback;
}

function memberVO(u) {
  return {
    id: u._id,
    nickname: u.nickname || '微信用户',
    avatarUrl: u.avatarUrl || '',
    phoneMasked: u.phoneMasked || '',
    remainingHours: u.remainingHours || 0,
    totalHours: u.totalHours || 0,
    memberLevel: LEVELS[u.memberLevelId] || LEVELS[1],
  };
}

route('POST', '/admin/login', async ({ data }) => {
  const account = (data.account || '').trim();
  const password = data.password || '';
  if (!account || !password) throw new BizError(3001, '请输入账号和密码');

  const res = await col('admin_user').where({ account }).limit(1).get().catch(() => ({ data: [] }));
  const admin = res.data && res.data[0];
  if (!admin) throw new BizError(3001, '账号或密码错误');

  const now = Date.now();
  if (admin.lockedUntil && new Date(admin.lockedUntil).getTime() > now) {
    const mins = Math.ceil((new Date(admin.lockedUntil).getTime() - now) / 60000);
    throw new BizError(3002, '账号已锁定，请 ' + mins + ' 分钟后再试');
  }

  const okPwd = sha256((admin.salt || '') + password) === admin.passwordHash;
  if (!okPwd) {
    const fails = (admin.loginFailCount || 0) + 1;
    const patch = { loginFailCount: fails, updatedAt: new Date() };
    if (fails >= MAX_FAIL) {
      patch.lockedUntil = new Date(now + LOCK_MS);
      patch.loginFailCount = 0;
    }
    await col('admin_user').doc(admin._id).update({ data: patch }).catch(() => {});
    throw new BizError(3001, '账号或密码错误');
  }

  await col('admin_user')
    .doc(admin._id)
    .update({ data: { loginFailCount: 0, lockedUntil: null, lastLoginAt: new Date() } })
    .catch(() => {});

  return {
    token: sign({ aid: admin._id, role: admin.role }),
    admin: adminVO(admin),
    permissions: permissionsOf(admin.role),
  };
});

route('GET', '/admin/me', async ({ token }) => {
  const admin = await requireAdmin(token);
  return { admin: adminVO(admin), permissions: permissionsOf(admin.role) };
});

/**
 * 工作台概览
 */
route('GET', '/admin/overview', async ({ token }) => {
  const admin = await requireAdmin(token);
  const d = new Date(Date.now() + 8 * 3600 * 1000);
  const date = d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());

  const dayStart = new Date(date + 'T00:00:00+08:00');
  const dayEnd = new Date(dayStart.getTime() + 86400000);

  const [courseRes, bookingRes, ledgerRes, bannerRes] = await Promise.all([
    col('course').where({ courseDate: date }).limit(100).get().catch(() => ({ data: [] })),
    col('booking')
      .where({ status: 1, startAt: _.and(_.gte(dayStart), _.lt(dayEnd)) })
      .limit(300)
      .get()
      .catch(() => ({ data: [] })),
    col('hour_ledger').limit(200).get().catch(() => ({ data: [] })),
    col('banner').where({ status: 1 }).limit(20).get().catch(() => ({ data: [] })),
  ]);

  const courses = courseRes.data || [];
  const todayLogs = (ledgerRes.data || []).filter((l) => {
    const t = new Date(l.createdAt);
    return dateOfCST(t) === date;
  });

  const activeBookings = bookingRes.data || [];
  const nowMs = Date.now();
  const ongoingCourses = courses.filter(
    (c) => new Date(c.startAt).getTime() <= nowMs && nowMs < new Date(c.endAt).getTime()
  );
  const upcomingCourses = courses.filter((c) => new Date(c.startAt).getTime() > nowMs);
  const needCheckin = activeBookings.filter((b) => new Date(b.startAt).getTime() <= nowMs);

  const shopStatus = await readConfigValue('shop_status', { open: true, hours: '09:00 - 21:00', notice: '' });

  return {
    date,
    storeName: 'ST Alive 普拉提工作室',
    adminName: admin.name || '',
    adminAvatar: admin.avatarUrl || '',
    role: admin.role,
    roleName: { 1: '店长', 2: '教练', 3: '店员' }[admin.role] || '员工',
    permissions: permissionsOf(admin.role),
    courseCount: courses.length,
    ongoingCount: ongoingCourses.length,
    upcomingCount: upcomingCourses.length,
    pendingBookings: new Set(activeBookings.map((b) => b.userId)).size,
    pendingClasses: activeBookings.length,
    pendingCheckin: needCheckin.length,
    hourChanges: todayLogs.length,
    activeSlots: (bannerRes.data || []).length,
    shopOpen: shopStatus.open !== false,
    shopHours: shopStatus.hours || '09:00 - 21:00',
    shopNotice: shopStatus.notice || '',
  };
});

function pad2(n) {
  return n < 10 ? '0' + n : String(n);
}

function dateOfCST(d) {
  const x = new Date(d.getTime() + 8 * 3600 * 1000);
  return x.getUTCFullYear() + '-' + pad2(x.getUTCMonth() + 1) + '-' + pad2(x.getUTCDate());
}

/**
 * 某天的预约名单（含会员信息）
 */
route('GET', '/admin/bookings', async ({ data, token }) => {
  const admin = await requireAdmin(token);
  requirePerm(admin, 'members');

  const d = new Date(Date.now() + 8 * 3600 * 1000);
  const today = d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
  const date = String(data.date || today);

  const dayStart = new Date(date + 'T00:00:00+08:00');
  const dayEnd = new Date(dayStart.getTime() + 86400000);

  const page = Math.max(1, Number(data.page) || 1);
  const size = Math.min(50, Number(data.size) || 20);

  const res = await col('booking')
    .where({ startAt: _.and(_.gte(dayStart), _.lt(dayEnd)) })
    .limit(300)
    .get()
    .catch(() => ({ data: [] }));

  const allRows = (res.data || []).sort(
    (a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime()
  );
  const rows = allRows.slice((page - 1) * size, page * size);

  // 批量取会员信息
  const ids = Array.from(new Set(rows.map((r) => r.userId).filter(Boolean)));
  const users = {};
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    const ur = await col('user').where({ _id: _.in(chunk) }).limit(50).get().catch(() => ({ data: [] }));
    (ur.data || []).forEach((u) => {
      users[u._id] = u;
    });
  }

  const list = rows.map((b) => {
    const u = users[b.userId] || {};
    return {
      id: b._id,
      userId: b.userId,
      nickname: u.nickname || '微信用户',
      phoneMasked: u.phoneMasked || '',
      remainingHours: u.remainingHours || 0,
      courseTitle: b.courseTitle,
      courseDate: b.courseDate,
      timeText: b.timeText,
      startAt: b.startAt,
      teacherName: b.teacherName,
      status: b.status,
      statusText: { 1: '待上课', 2: '已取消', 3: '已完成', 4: '旷课', 5: '商家取消' }[b.status] || '未知',
      checkinAt: b.checkinAt || null,
      hoursConsumed: b.hoursConsumed || 0,
    };
  });

  const active = list.filter((b) => b.status === 1);
  return {
    date,
    page,
    size,
    hasMore: page * size < allRows.length,
    total: active.length,
    people: new Set(active.map((b) => b.userId)).size,
    list,
  };
});

/**
 * 手机号后四位核销：查出今天的预约并标记到课
 */
route('POST', '/admin/checkin', async ({ data, token }) => {
  const admin = await requireAdmin(token);
  requirePerm(admin, 'members');

  const tail = String(data.phoneTail || '').replace(/\D/g, '').slice(-4);
  if (tail.length !== 4) throw new BizError(4001, '请输入手机号后四位');
  const bookingId = String(data.bookingId || '');

  const d = new Date(Date.now() + 8 * 3600 * 1000);
  const date = d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
  const dayStart = new Date(date + 'T00:00:00+08:00');
  const dayEnd = new Date(dayStart.getTime() + 86400000);

  const res = await col('booking')
    .where({ status: 1, startAt: _.and(_.gte(dayStart), _.lt(dayEnd)) })
    .limit(200)
    .get()
    .catch(() => ({ data: [] }));
  const rows = res.data || [];

  const ids = Array.from(new Set(rows.map((r) => r.userId).filter(Boolean)));
  const users = {};
  for (let i = 0; i < ids.length; i += 50) {
    const ur = await col('user').where({ _id: _.in(ids.slice(i, i + 50)) }).limit(50).get().catch(() => ({ data: [] }));
    (ur.data || []).forEach((u) => {
      users[u._id] = u;
    });
  }

  const candidates = rows
    .map((b) => {
      const u = users[b.userId] || {};
      return {
        bookingId: b._id,
        nickname: u.nickname || '微信用户',
        phoneMasked: u.phoneMasked || '',
        courseTitle: b.courseTitle,
        timeText: b.timeText,
        startAt: b.startAt,
        checkinAt: b.checkinAt || null,
      };
    })
    .filter((b) => b.phoneMasked.slice(-4) === tail);

  if (bookingId) {
    const one = await col('booking').doc(bookingId).get().catch(() => null);
    if (!one || !one.data) throw new BizError(2001, '预约不存在');
    if (one.data.status !== 1) throw new BizError(2009, '该预约已处理过');
    await col('booking').doc(bookingId).update({ data: { status: 3, checkinAt: new Date(), updatedAt: new Date() } });
    return { done: true, bookingId };
  }

  if (candidates.length === 0) throw new BizError(2007, '今天没有匹配的预约');
  if (candidates.length === 1) {
    const target = candidates[0];
    await col('booking').doc(target.bookingId).update({ data: { status: 3, checkinAt: new Date(), updatedAt: new Date() } });
    return { done: true, bookingId: target.bookingId, matched: target };
  }

  return { done: false, list: candidates };
});

/**
 * 员工账号：列表 / 新建（仅店长）
 */
route('GET', '/admin/staff', async ({ token }) => {
  const admin = await requireAdmin(token);
  if (admin.role !== 1) throw new BizError(3003, '只有店长可以管理账号');

  const res = await col('admin_user').limit(50).get().catch(() => ({ data: [] }));
  const list = (res.data || []).map((a) => ({
    id: a._id,
    account: a.account,
    name: a.name,
    role: a.role,
    roleName: { 1: '店长', 2: '教练', 3: '店员' }[a.role] || '员工',
    status: a.status,
    teacherId: a.teacherId || '',
  }));
  return { list, total: list.length };
});

route('POST', '/admin/staff', async ({ data, token }) => {
  const admin = await requireAdmin(token);
  if (admin.role !== 1) throw new BizError(3003, '只有店长可以创建账号');

  const account = String(data.account || '').trim().toLowerCase();
  const name = String(data.name || '').trim();
  const role = Number(data.role) || 3;
  const password = String(data.password || 'st123456');

  if (!/^[a-z0-9_]{3,20}$/.test(account)) throw new BizError(4001, '账号需为 3-20 位字母数字');
  if (!name) throw new BizError(4001, '请填写姓名');
  if (password.length < 6) throw new BizError(4001, '密码至少 6 位');

  const dup = await col('admin_user').where({ account }).limit(1).get().catch(() => ({ data: [] }));
  if (dup.data && dup.data[0]) throw new BizError(2004, '账号已存在');

  const salt = 'st_alive_salt';
  const now = new Date();
  const added = await col('admin_user').add({
    data: {
      account,
      salt,
      passwordHash: sha256(salt + password),
      name,
      role,
      teacherId: role === 2 ? String(data.teacherId || '') : '',
      status: 1,
      loginFailCount: 0,
      lockedUntil: null,
      lastLoginAt: null,
      createdAt: now,
      updatedAt: now,
    },
  });

  return { id: added._id, account, name, role };
});

/**
 * 店长补建默认员工账号（coach / staff）
 */
route('POST', '/admin/ensure-staff', async ({ token }) => {
  const admin = await requireAdmin(token);
  if (admin.role !== 1) throw new BizError(3003, '只有店长可以创建账号');

  const salt = 'st_alive_salt';
  const hash = sha256(salt + 'st123456');
  const now = new Date();

  const accounts = [
    { id: 'coach_1', account: 'coach', name: 'Mino', role: 2, teacherId: 't_mino' },
    { id: 'staff_1', account: 'staff', name: '前台', role: 3 },
  ];
  const created = [];

  for (const a of accounts) {
    const exist = await col('admin_user').doc(a.id).get().catch(() => null);
    if (exist && exist.data) continue;
    await col('admin_user').doc(a.id).set({
      data: {
        account: a.account,
        salt,
        passwordHash: hash,
        name: a.name,
        role: a.role,
        teacherId: a.teacherId || '',
        status: 1,
        loginFailCount: 0,
        lockedUntil: null,
        lastLoginAt: null,
        createdAt: now,
        updatedAt: now,
      },
    });
    created.push(a.account);
  }

  return { created };
});

/**
 * 员工看自己的课：店长看全部，店员只看绑定给自己的课
 */
route('GET', '/admin/my-courses', async ({ data, token }) => {
  const admin = await requireAdmin(token);
  requirePerm(admin, 'student');

  const d = new Date(Date.now() + 8 * 3600 * 1000);
  const today = d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
  const date = String(data.date || today);

  const where = { courseDate: date };
  if (admin.role !== 1 && admin.teacherId) where.teacherId = admin.teacherId;

  const res = await col('course').where(where).limit(100).get().catch(() => ({ data: [] }));
  const list = (res.data || [])
    .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime())
    .map((c) => ({
      id: c._id,
      title: c.title,
      timeText: c.timeText,
      startAt: c.startAt,
      endAt: c.endAt,
      teacherName: c.teacherName || '',
      bookedCount: c.bookedCount || 0,
      capacity: c.capacity || 0,
      status: c.status,
      statusText: c.status === 2 ? '已取消' : new Date(c.endAt).getTime() <= Date.now() ? '已结束' : '待上课',
    }));

  return {
    date,
    role: admin.role,
    scoped: admin.role !== 1 && !!admin.teacherId,
    list,
    totalPeople: list.reduce((n, c) => n + c.bookedCount, 0),
  };
});

/**
 * 某节课的预约名单（含完整手机号，仅员工可见）
 */
route('GET', '/admin/courses/:id/students', async ({ params, token }) => {
  const admin = await requireAdmin(token);
  requirePerm(admin, 'student');

  const res = await col('booking')
    .where({ courseId: params.id, status: _.in([1, 3]) })
    .limit(100)
    .get()
    .catch(() => ({ data: [] }));

  const rows = res.data || [];
  const ids = Array.from(new Set(rows.map((r) => r.userId).filter(Boolean)));
  const users = {};
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    const ur = await col('user').where({ _id: _.in(chunk) }).limit(50).get().catch(() => ({ data: [] }));
    (ur.data || []).forEach((u) => {
      users[u._id] = u;
    });
  }

  const list = rows.map((b) => {
    const u = users[b.userId] || {};
    return {
      id: b._id,
      nickname: u.nickname || '微信用户',
      phone: decryptPhone(u.phoneEnc) || '',
      phoneMasked: u.phoneMasked || '',
      status: b.status,
      statusText: b.status === 3 ? '已完成' : '待上课',
      checkinAt: b.checkinAt || null,
    };
  });

  return { list, total: list.length };
});

/**
 * 数据自检：确认课表/教练/活动是否真的落库
 */
route('GET', '/admin/seed-check', async ({ token }) => {
  await requireAdmin(token);

  const [courseRes, teacherRes, actRes] = await Promise.all([
    col('course').limit(1000).get().catch(() => ({ data: [] })),
    col('teacher').limit(100).get().catch(() => ({ data: [] })),
    col('activity').limit(100).get().catch(() => ({ data: [] })),
  ]);

  const courses = courseRes.data || [];
  const byDate = {};
  courses.forEach((c) => {
    byDate[c.courseDate] = (byDate[c.courseDate] || 0) + 1;
  });
  const dates = Object.keys(byDate).sort();

  return {
    totalCourses: courses.length,
    firstDate: dates[0] || '',
    lastDate: dates[dates.length - 1] || '',
    days: dates.length,
    byDate,
    teachers: (teacherRes.data || []).length,
    activities: (actRes.data || []).length,
    sample: courses.slice(0, 3).map((c) => ({ title: c.title, date: c.courseDate, time: c.timeText })),
  };
});

route('GET', '/admin/members', async ({ data, token }) => {
  await requireAdmin(token);
  const keyword = (data.keyword || '').trim();
  if (!keyword) return { list: [], total: 0 };

  const conditions = [];
  if (/^\d{11}$/.test(keyword)) {
    conditions.push({ phoneHash: sha256(keyword) });
  }
  conditions.push({ nickname: db.RegExp({ regexp: keyword, options: 'i' }) });

  const res = await col('user')
    .where(_.or(conditions))
    .limit(20)
    .get()
    .catch(() => ({ data: [] }));

  const list = (res.data || []).map(memberVO);
  const visits = await lastVisits(list.map((m) => m.id));
  list.forEach((m) => {
    const v = visits[m.id];
    m.lastVisitAt = v ? v.at : null;
    m.lastVisitText = visitText(v && v.at);
    m.lastVisitCourse = v ? v.course : '';
    m.hadVisit = !!v;
  });
  return { list, total: list.length };
});

route('GET', '/admin/members/:id', async ({ params, token }) => {
  await requireAdmin(token);
  let res;
  try {
    res = await col('user').doc(params.id).get();
  } catch (e) {
    res = null;
  }
  if (!res || !res.data) throw new BizError(2001, '用户不存在');

  const [bookRes, ledgerRes, vioRes] = await Promise.all([
    col('booking').where({ userId: params.id }).limit(50).get().catch(() => ({ data: [] })),
    col('hour_ledger').where({ userId: params.id }).limit(50).get().catch(() => ({ data: [] })),
    col('violation_record').where({ userId: params.id }).limit(50).get().catch(() => ({ data: [] })),
  ]);

  const byTimeDesc = (a, b) => new Date(b.createdAt || b.occurredAt || 0).getTime() - new Date(a.createdAt || a.occurredAt || 0).getTime();

  const detailVisits = await lastVisits([params.id]);
  const dv = detailVisits[params.id];
  const visitCount = (bookRes.data || []).filter((b) => b.status === 3).length;

  const memberFull = memberVO(res.data);
  memberFull.phone = decryptPhone(res.data.phoneEnc) || '';
  memberFull.violationCount = (vioRes.data || []).length;

  return {
    member: memberFull,
    lastVisit: {
      at: dv ? dv.at : null,
      text: visitText(dv && dv.at),
      course: dv ? dv.course : '',
    },
    visitCount,
    bookings: (bookRes.data || []).sort(byTimeDesc).slice(0, 20),
    ledger: (ledgerRes.data || []).sort(byTimeDesc).slice(0, 20),
    violations: (vioRes.data || []).sort(byTimeDesc).slice(0, 20),
  };
});

/**
 * 课时充值 / 调整
 * 正数充值，负数扣减；余额不足时拒绝
 */
const REASONS = {
  purchase: '购课',
  gift: '赠送',
  makeup: '补课',
  correction: '纠错',
  other: '其他',
};

route('POST', '/admin/members/:id/hours', async ({ data, params, token }) => {
  const admin = await requireAdmin(token);
  requirePerm(admin, 'hours');

  const requestId = String(data.requestId || '').trim();
  const reason = REASONS[data.reason] ? data.reason : 'other';
  const change = Number(data.changeHours);
  const remark = (data.remark || '').trim();

  if (!change || isNaN(change) || Math.floor(change) !== change) {
    throw new BizError(4001, '课时数必须是非 0 整数');
  }
  if (Math.abs(change) > 999) throw new BizError(4001, '单次调整不能超过 999 课时');
  if (reason === 'other' && !remark) throw new BizError(4001, '选择「其他」时请填写备注');

  const currentUser = async () => {
    const r = await col('user').doc(params.id).get().catch(() => null);
    return r && r.data ? r.data : null;
  };

  // 幂等：同一 requestId 只生效一次，防止连点重复加课
  if (requestId) {
    const existed = await col('hour_ledger').doc('hl_' + requestId).get().catch(() => null);
    if (existed && existed.data) {
      const u = await currentUser();
      return { remainingHours: u ? u.remainingHours : 0, duplicate: true };
    }
    try {
      await col('idempotency').add({
        data: { _id: requestId, type: 'hours', adminId: admin._id, createdAt: new Date() },
      });
    } catch (e) {
      const u = await currentUser();
      return { remainingHours: u ? u.remainingHours : 0, duplicate: true };
    }
  }

  const user = await currentUser();
  if (!user) throw new BizError(2001, '用户不存在');

  if (change < 0) {
    const upd = await col('user')
      .where({ _id: params.id, remainingHours: _.gte(-change) })
      .update({ data: { remainingHours: _.inc(change), updatedAt: new Date() } });
    if (!upd.stats || upd.stats.updated !== 1) throw new BizError(4002, '余额不足，无法扣减');
  } else {
    await col('user')
      .doc(params.id)
      .update({ data: { remainingHours: _.inc(change), totalHours: _.inc(change), updatedAt: new Date() } });
  }

  const fresh = await currentUser();
  const balanceAfter = fresh.remainingHours;
  const finalRemark = remark || REASONS[reason];

  const ledger = {
    userId: params.id,
    changeType: change > 0 ? 1 : 5,
    changeHours: change,
    balanceBefore: balanceAfter - change,
    balanceAfter,
    bizType: 'admin',
    bizId: admin._id,
    reason,
    reasonText: REASONS[reason],
    remark: finalRemark,
    requestId,
    operatorType: 2,
    operatorId: admin._id,
    createdAt: new Date(),
  };

  if (requestId) await col('hour_ledger').doc('hl_' + requestId).set({ data: ledger });
  else await col('hour_ledger').add({ data: ledger });

  await col('admin_operation_log').add({
    data: {
      adminId: admin._id,
      action: 'member.recharge',
      targetType: 'user',
      targetId: params.id,
      beforeJson: { remainingHours: user.remainingHours },
      afterJson: { remainingHours: balanceAfter, change, reason, remark: finalRemark },
      createdAt: new Date(),
    },
  });

  return { remainingHours: balanceAfter, duplicate: false };
});
