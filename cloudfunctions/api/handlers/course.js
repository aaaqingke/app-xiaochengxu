const { route } = require('../router');
const { col, _ } = require('../lib/db');
const { requireUser } = require('../lib/auth');

const TEACHER_BGS = [
  'linear-gradient(135deg,#DCD3D1,#BFA9A6)',
  'linear-gradient(135deg,#CFD6CC,#A8B5A6)',
  'linear-gradient(135deg,#D9D2C6,#B9AE9C)',
  'linear-gradient(135deg,#D8D3C9,#B7B1A4)',
];

const PERIODS = {
  am: [0, 12],
  pm: [12, 18],
  night: [18, 24],
};

function hourOf(dateLike) {
  const d = new Date(dateLike);
  // 云函数运行在 UTC，转成东八区小时
  return (d.getUTCHours() + 8) % 24;
}

function statusOf(course, now) {
  if (course.status === 2) return { status: 'cancelled', text: '已取消', canBook: false, reason: '课程已取消' };
  if (now >= new Date(course.endAt)) return { status: 'ended', text: '结束', canBook: false, reason: '课程已结束' };
  if (course.bookedCount >= course.capacity) return { status: 'full', text: '已满', canBook: false, reason: '本课程已满员' };
  if (course.bookingClosed) return { status: 'stopped', text: '已停止预约', canBook: false, reason: '已停止预约' };
  if (now >= new Date(course.startAt)) return { status: 'started', text: '进行中', canBook: false, reason: '课程已开始' };
  return { status: 'available', text: '可预约', canBook: true, reason: '' };
}

function decorate(course, teacher, index, now, myBookingId) {
  const st = statusOf(course, now);
  const remaining = Math.max(0, (course.capacity || 0) - (course.bookedCount || 0));
  const booked = !!myBookingId;
  return {
    id: course._id,
    title: course.title,
    courseDate: course.courseDate,
    startAt: course.startAt,
    endAt: course.endAt,
    timeText: course.timeText || '',
    durationMinutes: course.durationMinutes || 60,
    teacherId: course.teacherId,
    teacherName: (teacher && teacher.name) || course.teacherName || '',
    teacherInitial: ((teacher && teacher.name) || course.teacherName || '').slice(0, 1).toUpperCase(),
    teacherAvatar: (teacher && teacher.avatarUrl) || '',
    teacherTitle: (teacher && teacher.title) || '',
    teacherBg: TEACHER_BGS[index % TEACHER_BGS.length],
    language: course.language || '中文',
    room: course.room || '',
    bookedCount: course.bookedCount || 0,
    capacity: course.capacity || 0,
    remaining,
    consumedHours: course.consumedHours || 1,
    status: booked ? 'booked' : st.status,
    statusText: booked ? '已预约' : st.text,
    canBook: st.canBook && !booked,
    blockReason: booked ? '你已预约该课程' : st.reason,
    myBookingId: myBookingId || '',
  };
}

async function loadTeacherMap() {
  const res = await col('teacher').where({ status: 1 }).limit(100).get().catch(() => ({ data: [] }));
  const map = {};
  (res.data || []).forEach((t) => {
    map[t._id] = t;
  });
  return map;
}

async function loadMyBookings(userId, date) {
  if (!userId) return {};
  const res = await col('booking').where({ userId, status: 1, courseDate: date }).limit(50).get().catch(() => ({ data: [] }));
  const map = {};
  (res.data || []).forEach((b) => {
    map[b.courseId] = b._id;
  });
  return map;
}

/**
 * 课程卡 / 会员卡列表
 */
route('GET', '/products', async () => {
  const res = await col('course_product')
    .where({ status: 1 })
    .limit(50)
    .get()
    .catch(() => ({ data: [] }));

  let list = (res.data || []).sort((a, b) => (a.sort || 0) - (b.sort || 0));

  if (!list.length) {
    list = [
      { _id: 'p_1', name: '一对一试教（1次卡）', price: 680, validity: '60天', hours: 1, coverImage: '/assets/venue-1.jpg', tag: '' },
      { _id: 'p_2', name: '团课月卡（10次卡）', price: 2200, validity: '30天', hours: 10, coverImage: '/assets/venue-2.jpg', tag: '' },
    ];
  }

  return {
    list: list.map((p) => ({
      id: p._id,
      name: p.name,
      price: Number(p.price) || 0,
      priceText: '¥' + (Number(p.price) || 0).toFixed(2),
      validity: p.validity || '',
      hours: p.hours || 0,
      coverImage: p.coverImage || '',
      tag: p.tag || '',
    })),
  };
});

/**
 * 课程列表：支持课程类型 / 教练 / 时段 / 只看有位
 */
route('GET', '/courses', async ({ data, token }) => {
  const date = data.date;
  if (!date) return { date: '', total: 0, list: [] };

  let user = null;
  if (token) {
    user = await requireUser(token).catch(() => null);
  }

  const [courseRes, teacherMap, myBookings] = await Promise.all([
    col('course').where({ courseDate: date }).limit(100).get().catch(() => ({ data: [] })),
    loadTeacherMap(),
    loadMyBookings(user && user._id, date),
  ]);

  const now = new Date();
  const period = PERIODS[data.period];
  const list = (courseRes.data || [])
    .filter((c) => c.status !== 4)
    .filter((c) => {
      if (!data.typeId) return true;
      if (c.courseTypeId) return c.courseTypeId === data.typeId;
      // 老数据没有 courseTypeId 时，按课程内容自动归类
      const title = String(c.title || '');
      if (data.typeId === 'private') return /私教|1V1|一对一|定制/.test(title);
      if (data.typeId === 'space') return /场地/.test(title);
      return !/私教|1V1|一对一|定制|场地/.test(title);
    })
    .filter((c) => !data.teacherId || c.teacherId === data.teacherId)
    .filter((c) => !data.room || c.room === data.room)
    // 场地：只看选中教室的课；私教：只看选中教练的课
    .filter((c) => (data.typeId !== 'space' || !data.room || c.room === data.room))
    .filter((c) => {
      if (!period) return true;
      const h = hourOf(c.startAt);
      return h >= period[0] && h < period[1];
    })
    .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime())
    .map((c, i) => decorate(c, teacherMap[c.teacherId], i, now, myBookings[c._id]))
    .filter((c) => !data.onlyAvailable || c.canBook);

  return { date, total: list.length, list };
});

/**
 * 有课日期标记（用于日期条小圆点）
 * 注意：必须注册在 /courses/:id 之前，否则 "calendar" 会被当成 id
 */
route('GET', '/courses/calendar', async ({ data }) => {
  const start = data.start;
  const end = data.end;
  if (!start || !end) return {};

  const res = await col('course')
    .where({ courseDate: _.gte(start).and(_.lte(end)) })
    .limit(200)
    .get()
    .catch(() => ({ data: [] }));

  const map = {};
  (res.data || []).forEach((c) => {
    if (c.status === 4) return;
    map[c.courseDate] = (map[c.courseDate] || 0) + 1;
  });
  return map;
});

/**
 * 课程详情
 */
route('GET', '/courses/:id', async ({ params, token }) => {
  let user = null;
  if (token) user = await requireUser(token).catch(() => null);

  let res;
  try {
    res = await col('course').doc(params.id).get();
  } catch (e) {
    res = null;
  }
  if (!res || !res.data) return null;

  const course = res.data;
  const teacherRes = await col('teacher').doc(course.teacherId).get().catch(() => null);
  const teacher = teacherRes && teacherRes.data;

  let myBookingId = '';
  if (user) {
    const mine = await col('booking')
      .where({ userId: user._id, courseId: course._id, status: 1 })
      .limit(1)
      .get()
      .catch(() => ({ data: [] }));
    if (mine.data && mine.data[0]) myBookingId = mine.data[0]._id;
  }

  const vo = decorate(course, teacher, 0, new Date(), myBookingId);
  vo.rules = {
    cancelDeadlineHours: 2,
    monthlyCancelLimit: 1,
    noShowGraceMinutes: 30,
  };
  vo.cancelDeadlineAt = new Date(new Date(course.startAt).getTime() - 2 * 3600 * 1000);
  return vo;
});
