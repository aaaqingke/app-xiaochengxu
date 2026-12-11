const cloud = require('wx-server-sdk');
const crypto = require('crypto');
const { WEEKLY } = require('./schedule');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

const db = cloud.database();

const COLLECTIONS = [
  'user',
  'teacher',
  'course',
  'booking',
  'booking_lock',
  'cancel_quota',
  'cancel_record',
  'hour_ledger',
  'violation_record',
  'banner',
  'activity',
  'course_product',
  'sys_config',
  'notification',
  'admin_user',
  'admin_operation_log',
  'idempotency',
  'space_slot',
  'space_booking',
];

function pad(n) {
  return n < 10 ? '0' + n : String(n);
}

function dateInCST(offsetDays) {
  const now = new Date();
  const cst = new Date(now.getTime() + 8 * 3600 * 1000 + offsetDays * 86400000);
  return cst.getUTCFullYear() + '-' + pad(cst.getUTCMonth() + 1) + '-' + pad(cst.getUTCDate());
}

function at(dateStr, hhmm) {
  return new Date(dateStr + 'T' + hhmm + ':00+08:00');
}

function weekdayOf(dateStr) {
  const d = new Date(dateStr + 'T12:00:00+08:00');
  const w = d.getUTCDay();
  return w === 0 ? 7 : w;
}

function sha256(text) {
  return crypto.createHash('sha256').update(text).digest('hex');
}

function courseTitle(item) {
  if (item.type === 'custom') return '双人定制';
  const v = item.type === 'v3' ? '1V3 Reformer' : '1V2 Reformer';
  return item.title + ' — ' + v;
}

const TEACHERS = [
  {
    id: 't_cici',
    name: 'Cici',
    title: '资深教练',
    intro: 'Polestar Pilates 北极星全场馆认证教练，专注体态评估与产后修复。课程节奏克制，强调呼吸与骨盆中立位的重建。',
    certifications: ['Polestar Pilates北极星全场馆认证', 'Octocore指导师认证', '4-D姿势评估认证', '孕产工作坊', 'Spine fitter工作坊', '解剖工作坊'],
    specialties: ['体态', '产后', '核心'],
    yearsExp: 8,
    featured: true,
    sort: 1,
    language: '中文',
  },
  {
    id: 't_meiqiao',
    name: 'Meiqiao',
    title: '认证导师',
    intro: 'Polestar Pilates 北极星全场馆认证，擅长以器械辅助建立深层核心控制，帮助久坐人群改善腰背不适。',
    certifications: ['Polestar Pilates北极星全场馆认证', 'Octocore指导师认证', '解剖工作坊'],
    specialties: ['核心', '塑形'],
    yearsExp: 6,
    featured: true,
    sort: 2,
    language: '中文',
  },
  {
    id: 't_mino',
    name: 'Mino',
    title: '认证导师',
    intro: 'Polestar Pilates 北极星全场馆认证，中文&日语授课。擅长肩颈释放与呼吸模式重建，课堂安静、精准。',
    certifications: ['Polestar Pilates北极星全场馆认证', '4-D姿势评估认证'],
    specialties: ['肩背', '呼吸'],
    yearsExp: 5,
    featured: true,
    sort: 3,
    language: '中文&日语',
  },
  {
    id: 't_limi',
    name: 'LiMi',
    title: '教练',
    intro: 'Polestar Pilates 北极星全场馆认证，专注臀腿线条与下肢力线调整。',
    certifications: ['Polestar Pilates北极星全场馆认证'],
    specialties: ['臀腿', '下肢力线'],
    yearsExp: 3,
    featured: false,
    sort: 4,
    language: '中文',
  },
  {
    id: 't_xiaoxiao',
    name: '笑笑',
    title: '教练',
    intro: 'Polestar Pilates 北极星全场馆认证，课堂节奏轻快，擅长基础入门与肩背课程。',
    certifications: ['Polestar Pilates北极星全场馆认证', '解剖工作坊'],
    specialties: ['入门', '肩背'],
    yearsExp: 4,
    featured: false,
    sort: 5,
    language: '中文',
  },
];

async function ensureCollections() {
  const created = [];
  for (let i = 0; i < COLLECTIONS.length; i++) {
    try {
      await db.createCollection(COLLECTIONS[i]);
      created.push(COLLECTIONS[i]);
    } catch (e) {
      // 已存在
    }
  }
  return created;
}

async function setDoc(collection, id, data) {
  await db.collection(collection).doc(id).set({ data });
}

async function inChunks(list, size, fn) {
  for (let i = 0; i < list.length; i += size) {
    await Promise.all(list.slice(i, i + size).map(fn));
  }
}

async function seedCourses(now) {
// ---------- 清理旧版演示课（失败不影响主流程） ----------
try {
  const legacy = await db
    .collection('course')
    .where({ title: db.RegExp({ regexp: '——' }) })
    .limit(100)
    .get();
  for (let i = 0; i < (legacy.data || []).length; i++) {
    await db.collection('course').doc(legacy.data[i]._id).remove().catch(() => {});
  }
} catch (e) {
  console.warn('[init] 清理旧演示课跳过', e && e.message);
}

// 清掉上一轮种子课程（只删带 seed 标记的，商家自己排的课不受影响）
try {
  await db.collection('course').where({ seed: true }).remove();
} catch (e) {
  console.warn('[init] 清理上轮种子课跳过', e && e.message);
}

// 兼容更早的 id 格式：c_日期_时分（不含老师后缀）
try {
  const old = await db
    .collection('course')
    .where({ _id: db.RegExp({ regexp: '^c_[0-9]{4}-[0-9]{2}-[0-9]{2}_[0-9]{4}$' }) })
    .limit(200)
    .get();
  for (let i = 0; i < (old.data || []).length; i++) {
    await db.collection('course').doc(old.data[i]._id).remove().catch(() => {});
  }
} catch (e) {
  console.warn('[init] 清理旧 id 课程跳过', e && e.message);
}

// ---------- 课表：按周模板铺 14 天 ----------
const courseDocs = [];
for (let offset = 0; offset < 14; offset++) {
  const day = dateInCST(offset);
  const dow = weekdayOf(day);
  const items = WEEKLY.filter((w) => w.day === dow);
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const teacher = TEACHERS.find((t) => t.id === item.teacher) || {};
    courseDocs.push({
      id: 'c_' + day + '_' + item.start.replace(':', '') + '_' + item.teacher.slice(2),
      data: {
        courseDate: day,
        startAt: at(day, item.start),
        endAt: at(day, item.end),
        timeText: item.start + '-' + item.end,
        durationMinutes: 60,
        teacherId: item.teacher,
        courseTypeId: item.type === 'custom' ? 'private' : 'group',
        title: courseTitle(item),
        room: '四明别墅教室',
        capacity: item.cap,
        bookedCount: 0,
        consumedHours: 1,
        language: teacher.language || '中文',
        bookingClosed: false,
        seed: true,
        status: 1,
        createdAt: now,
        updatedAt: now,
      },
    });
  }
}

let failed = 0;
await inChunks(courseDocs, 20, async (c) => {
  try {
    await setDoc('course', c.id, c.data);
  } catch (e) {
    failed += 1;
  }
});

return { total: courseDocs.length, failed };
}

exports.main = async (event = {}) => {
  const secret = process.env.INIT_SECRET;
  if (secret && event.secret !== secret) {
    return { code: 3003, message: '初始化密钥不正确', data: null };
  }

  const created = await ensureCollections();
  const now = new Date();
  const today = dateInCST(0);

  // 课程优先写入，避免后续步骤耗时导致课表没落库
  const seeded = await seedCourses(now);
  if (event.only === 'courses') {
    return { code: 0, message: '课表已写入', data: { date: today, courses: seeded.total, failed: seeded.failed } };
  }

  // ---------- 配置 ----------
  await setDoc('sys_config', 'venue_info', {
    value: {
      name: 'ST Alive 普拉提工作室',
      addresses: ['四明别墅教室：愚园路576弄47号1楼前门', '愚园坊教室：愚园路483弄14号101后门'],
      address: '上海市静安区愚园路576弄',
      phone: '15601910296',
      latitude: 31.2235,
      longitude: 121.4372,
    },
    updatedAt: now,
  });

  await setDoc('sys_config', 'rules', {
    value: {
      cancelDeadlineHours: 2,
      monthlyCancelLimit: 1,
      noShowGraceMinutes: 30,
      bookingCutoffMinutes: 0,
      newUserGiftHours: 10,
      requirePhoneForBooking: true,
    },
    updatedAt: now,
  });

  await setDoc('sys_config', 'environments', {
    value: [
      { caption: '器械区', imageUrl: '/assets/venue-1.jpg', bg: 'linear-gradient(135deg,#DCD7CC,#BDB6A8)' },
      { caption: '普拉提床区', imageUrl: '/assets/venue-2.jpg', bg: 'linear-gradient(135deg,#CBD3C9,#A6B3A4)' },
      { caption: '私教区', imageUrl: '/assets/venue-4.jpg', bg: 'linear-gradient(135deg,#E2D8CB,#C6B7A5)' },
    ],
    updatedAt: now,
  });

  // ---------- 教练 ----------
  await inChunks(TEACHERS, 5, async (t) => {
    let existing = null;
    try {
      const r = await db.collection('teacher').doc(t.id).get();
      existing = r.data;
    } catch (e) {}

    await setDoc('teacher', t.id, {
      name: t.name,
      title: t.title,
      intro: t.intro,
      certifications: t.certifications,
      specialties: t.specialties,
      yearsExp: t.yearsExp,
      isFeatured: t.featured,
      sort: t.sort,
      language: t.language,
      avatarUrl: (existing && existing.avatarUrl) || '/assets/teacher-' + t.id.slice(2) + '.png',
      coverUrl: (existing && existing.coverUrl) || '',
      status: 1,
      createdAt: now,
      updatedAt: now,
    });
  });

  // ---------- Banner ----------
  const BANNERS = [
    { id: 'b_1', title: '把身体，交还给呼吸', subtitle: 'ST ALIVE · PILATES STUDIO', imageUrl: '/assets/venue-1.jpg', sort: 1 },
    { id: 'b_2', title: '1V2 器械小班', subtitle: 'REFORMER · 至多两人', imageUrl: '/assets/venue-2.jpg', sort: 2 },
    { id: 'b_3', title: '冬日体态计划', subtitle: '12.01 - 12.31', imageUrl: '/assets/venue-4.jpg', sort: 3 },
  ];
  for (let i = 0; i < BANNERS.length; i++) {
    const b = BANNERS[i];
    await setDoc('banner', b.id, {
      title: b.title,
      subtitle: b.subtitle,
      imageUrl: b.imageUrl,
      bg: 'linear-gradient(135deg,#C6CEC2 0%,#A9B7A8 100%)',
      linkType: 'none',
      linkValue: '',
      sort: b.sort,
      status: 1,
      startAt: null,
      endAt: null,
      auditStatus: 1,
      createdAt: now,
      updatedAt: now,
    });
  }

  // ---------- 活动 ----------
  const DEC_CONTENT = [
    '久坐、圆肩、腰背发紧，往往是呼吸与核心失联的信号。',
    '这个 12 月，用 4 周时间，把身体重新找回来。',
    '',
    '包含内容',
    '· 8 次 1V2 器械小班（每周 2 次，每次 60 分钟）',
    '· 1 次 4D 体态评估与训练建议',
    '· 教练一对一课后反馈',
    '',
    '适合人群',
    '· 每天久坐 6 小时以上',
    '· 圆肩驼背、肩颈紧张',
    '· 想在年末建立稳定的练习习惯',
    '',
    '时间与地点',
    '12.01 - 12.31 · 愚园路 576 弄 47 号 1 楼前门',
    '',
    '名额与费用',
    '限 8 人 · 8 课时 · 参考价 ¥1,680',
    '',
    '报名方式',
    '点击下方「去约课」，选择标有 1V2 Reformer 的课程即可，或到店咨询前台。',
  ].join('\n');

  const ACTIVITIES = [
    {
      id: 'a_dec',
      title: '十二月 · 冬日体态计划',
      subtitle: '4 周小班 + 体态评估，限 8 人',
      dateText: '12.01 - 12.31',
      tag: '12月限定',
      imageUrl: '/assets/activity-december.jpg',
      content: DEC_CONTENT,
      ctaText: '去约课',
      sort: 0,
    },
    {
      id: 'a_2',
      title: '新客体验 · 1V2 器械入门',
      subtitle: '第一次来，先上一节小班',
      dateText: '长期有效',
      tag: '新课',
      imageUrl: '/assets/venue-4.jpg',
      content: '首次到店可预约一节 1V2 器械入门，教练会带你熟悉器械与呼吸。\n\n适合零基础、想先体验再决定的朋友。\n到店请穿贴身运动服，赤足或穿防滑袜。',
      ctaText: '去约课',
      sort: 1,
    },
  ];
  for (let i = 0; i < ACTIVITIES.length; i++) {
    const a = ACTIVITIES[i];
    await setDoc('activity', a.id, {
      title: a.title,
      subtitle: a.subtitle || '',
      dateText: a.dateText,
      tag: a.tag,
      content: a.content || '',
      ctaText: a.ctaText || '',
      imageUrl: a.imageUrl,
      bg: 'linear-gradient(135deg,#D5DCCF,#AEBBA9)',
      sort: a.sort,
      status: 1,
      createdAt: now,
      updatedAt: now,
    });
  }

  // ---------- 课程卡 / 会员卡 ----------
  const PRODUCTS = [
    { id: 'p_1', name: '一对一试教（1次卡）', price: 680, validity: '60天', hours: 1, cover: '/assets/venue-1.jpg', tag: '体验首选', sort: 0 },
    { id: 'p_2', name: '团课月卡（10次卡）', price: 2200, validity: '30天', hours: 10, cover: '/assets/venue-2.jpg', tag: '人气', sort: 1 },
    { id: 'p_3', name: '1V2 器械小班（5次卡）', price: 1450, validity: '60天', hours: 5, cover: '/assets/venue-3.jpg', tag: '', sort: 2 },
  ];
  for (const p of PRODUCTS) {
    await setDoc('course_product', p.id, {
      name: p.name,
      price: p.price,
      validity: p.validity,
      hours: p.hours,
      coverImage: p.cover,
      tag: p.tag,
      sort: p.sort,
      status: 1,
      updatedAt: now,
    });
  }

  // ---------- 商家账号 ----------
  const salt = 'st_alive_salt';
  await setDoc('admin_user', 'admin_1', {
    account: 'admin',
    salt,
    passwordHash: sha256(salt + 'st123456'),
    name: '店长',
    role: 1,
    status: 1,
    loginFailCount: 0,
    lockedUntil: null,
    lastLoginAt: null,
    createdAt: now,
    updatedAt: now,
  });

  await setDoc('admin_user', 'coach_1', {
    account: 'coach',
    salt,
    passwordHash: sha256(salt + 'st123456'),
    name: 'Mino',
    role: 2,
    teacherId: 't_mino',
    status: 1,
    loginFailCount: 0,
    lockedUntil: null,
    lastLoginAt: null,
    createdAt: now,
    updatedAt: now,
  });

  await setDoc('admin_user', 'staff_1', {
    account: 'staff',
    salt,
    passwordHash: sha256(salt + 'st123456'),
    name: '前台',
    role: 3,
    status: 1,
    loginFailCount: 0,
    lockedUntil: null,
    lastLoginAt: null,
    createdAt: now,
    updatedAt: now,
  });

  return {
    code: 0,
    message: '初始化完成',
    data: {
      date: today,
      teachers: TEACHERS.length,
      courses: seeded.total,
      coursesFailed: seeded.failed,
      createdCollections: created,
    },
  };
};
