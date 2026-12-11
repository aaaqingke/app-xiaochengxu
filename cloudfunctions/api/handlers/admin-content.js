const cloud = require('wx-server-sdk');
const { route } = require('../router');
const { col, _ } = require('../lib/db');
const { BizError } = require('../lib/error');
const { requireAdmin, requirePerm } = require('../lib/admin');

/**
 * 文本内容安全检测（图片审核需配置回调，这里仅做文本同步检测）
 * 命中敏感词时 errCode = 87014
 */
async function safeText(content) {
  if (!content) return;
  try {
    await cloud.openapi.security.msgSecCheck({ content, version: 2, scene: 2, openid: 'system' });
  } catch (e) {
    const code = e && (e.errCode || 0);
    const msg = (e && (e.errMsg || e.message)) || '';
    if (code === 87014 || String(msg).indexOf('87014') >= 0) {
      throw new BizError(4005, '内容含敏感词，请修改后重试');
    }
  }
}

function parseDate(value) {
  if (!value) return null;
  const d = new Date(value + 'T00:00:00+08:00');
  return isNaN(d.getTime()) ? null : d;
}

/* ============================ Banner ============================ */

route('GET', '/admin/banners', async ({ token }) => {
  await requireAdmin(token);
  const res = await col('banner').limit(100).get().catch(() => ({ data: [] }));
  const list = (res.data || [])
    .sort((a, b) => (a.sort || 0) - (b.sort || 0))
    .map((b) => ({
      id: b._id,
      title: b.title || '',
      subtitle: b.subtitle || '',
      imageUrl: b.imageUrl || '',
      bg: b.bg || '',
      linkType: b.linkType || 'none',
      linkValue: b.linkValue || '',
      sort: b.sort || 0,
      status: b.status === 1 ? 1 : 0,
      startDate: b.startAt ? String(b.startAt).slice(0, 10) : '',
      endDate: b.endAt ? String(b.endAt).slice(0, 10) : '',
    }));
  return { list, total: list.length };
});

function bannerPayload(body) {
  if (!body.imageUrl && !body.bg) throw new BizError(4001, '请上传 Banner 图片');
  return {
    title: (body.title || '').trim(),
    subtitle: (body.subtitle || '').trim(),
    imageUrl: body.imageUrl || '',
    bg: body.bg || '',
    linkType: body.linkType || 'none',
    linkValue: (body.linkValue || '').trim(),
    sort: Number(body.sort) || 0,
    status: body.status === 0 || body.status === false ? 0 : 1,
    startAt: parseDate(body.startDate),
    endAt: parseDate(body.endDate),
  };
}

route('POST', '/admin/banners', async ({ data, token }) => {
  const admin = await requireAdmin(token);
  requirePerm(admin, 'activity');
  const payload = bannerPayload(data);
  await safeText(payload.title + ' ' + payload.subtitle);

  const now = new Date();
  const added = await col('banner').add({
    data: { ...payload, auditStatus: 1, createdBy: admin._id, createdAt: now, updatedAt: now },
  });

  await col('admin_operation_log').add({
    data: { adminId: admin._id, action: 'banner.create', targetType: 'banner', targetId: added._id, beforeJson: null, afterJson: payload, createdAt: now },
  }).catch(() => {});

  return { id: added._id };
});

route('PUT', '/admin/banners/:id', async ({ data, params, token }) => {
  const admin = await requireAdmin(token);
  requirePerm(admin, 'activity');
  const payload = bannerPayload(data);
  await safeText(payload.title + ' ' + payload.subtitle);

  const now = new Date();
  await col('banner').doc(params.id).update({ data: { ...payload, updatedAt: now } });

  await col('admin_operation_log').add({
    data: { adminId: admin._id, action: 'banner.update', targetType: 'banner', targetId: params.id, beforeJson: null, afterJson: payload, createdAt: now },
  }).catch(() => {});

  return { id: params.id };
});

route('DELETE', '/admin/banners/:id', async ({ params, token }) => {
  const admin = await requireAdmin(token);
  requirePerm(admin, 'activity');
  let res;
  try {
    res = await col('banner').doc(params.id).get();
  } catch (e) {
    res = null;
  }
  if (!res || !res.data) throw new BizError(2001, 'Banner 不存在');
  await col('banner').doc(params.id).remove();
  return { ok: true };
});

/* ============================ 课程卡 ============================ */

route('GET', '/admin/products', async ({ token }) => {
  const admin = await requireAdmin(token);
  requirePerm(admin, 'course');
  const res = await col('course_product').limit(100).get().catch(() => ({ data: [] }));
  const list = (res.data || []).sort((a, b) => (a.sort || 0) - (b.sort || 0));
  return { list };
});

function productPayload(body) {
  const name = String(body.name || '').trim();
  if (!name) throw new BizError(4001, '请填写名称');
  const price = Number(body.price);
  if (!(price >= 0)) throw new BizError(4001, '价格不合法');
  return {
    name,
    price,
    validity: String(body.validity || '').trim(),
    hours: Number(body.hours) || 0,
    coverImage: String(body.coverImage || ''),
    sort: Number(body.sort) || 0,
    status: body.status === 0 ? 0 : 1,
    updatedAt: new Date(),
  };
}

route('POST', '/admin/products', async ({ data, token }) => {
  const admin = await requireAdmin(token);
  requirePerm(admin, 'course');
  const payload = productPayload(data);
  const added = await col('course_product').add({ data: payload });
  return { id: added._id };
});

route('PUT', '/admin/products/:id', async ({ data, params, token }) => {
  const admin = await requireAdmin(token);
  requirePerm(admin, 'course');
  const payload = productPayload(data);
  await col('course_product').doc(params.id).update({ data: payload });
  return { ok: true };
});

route('DELETE', '/admin/products/:id', async ({ params, token }) => {
  const admin = await requireAdmin(token);
  requirePerm(admin, 'course');
  await col('course_product').doc(params.id).remove();
  return { ok: true };
});

/* ============================ 门店资料 ============================ */

async function readConfigValue(key, fallback) {
  try {
    const r = await col('sys_config').doc(key).get();
    if (r && r.data && r.data.value !== undefined) return r.data.value;
  } catch (e) {}
  return fallback;
}

route('PUT', '/admin/message-templates', async ({ data, token }) => {
  const admin = await requireAdmin(token);
  requirePerm(admin, 'shop');

  const value = {
    remind: String(data.remind || '').trim(),
    noshow: String(data.noshow || '').trim(),
  };
  await col('sys_config').doc('message_templates').set({ data: { value, updatedAt: new Date() } });
  return value;
});

route('PUT', '/admin/shop-status', async ({ data, token }) => {
  const admin = await requireAdmin(token);
  requirePerm(admin, 'shop');

  const open = data.open !== false;
  const hours = String(data.hours || '09:00 - 21:00').trim();
  const notice = String(data.notice || '').trim();

  await col('sys_config')
    .doc('shop_status')
    .set({ data: { value: { open, hours, notice }, updatedAt: new Date() } });

  return { open, hours, notice };
});

route('GET', '/admin/shop', async ({ token }) => {
  const admin = await requireAdmin(token);
  requirePerm(admin, 'shop');
  const venue = await readConfigValue('venue_info', {});
  const environments = await readConfigValue('environments', []);
  const status = await readConfigValue('shop_status', { open: true, hours: '09:00 - 21:00', notice: '' });
  const templates = await readConfigValue('message_templates', { remind: '', noshow: '' });
  return { venue, environments, status, templates };
});

route('PUT', '/admin/shop', async ({ data, token }) => {
  const admin = await requireAdmin(token);
  requirePerm(admin, 'shop');

  const v = data.venue || {};
  const name = String(v.name || '').trim();
  if (!name) throw new BizError(4001, '请填写门店名称');
  const phone = String(v.phone || '').trim();
  if (phone && !/^[0-9-]{6,20}$/.test(phone)) throw new BizError(4001, '电话格式不正确');

  await safeText(name + ' ' + (v.address || ''));

  const now = new Date();
  const venue = {
    name,
    addresses: Array.isArray(v.addresses) ? v.addresses.filter(Boolean) : [],
    address: String(v.address || '').trim(),
    phone,
    latitude: Number(v.latitude) || 0,
    longitude: Number(v.longitude) || 0,
  };

  const environments = Array.isArray(data.environments)
    ? data.environments
        .filter((e) => e && (e.imageUrl || e.caption))
        .slice(0, 6)
        .map((e, i) => ({
          caption: String(e.caption || '').trim(),
          imageUrl: e.imageUrl || '',
          bg: e.bg || 'linear-gradient(135deg,#DCD7CC,#BDB6A8)',
          sort: i,
        }))
    : [];

  await col('sys_config').doc('venue_info').set({ data: { value: venue, updatedAt: now } });
  await col('sys_config').doc('environments').set({ data: { value: environments, updatedAt: now } });

  await col('admin_operation_log').add({
    data: {
      adminId: admin._id,
      action: 'shop.update',
      targetType: 'shop',
      targetId: 'venue_info',
      beforeJson: null,
      afterJson: { name: venue.name, phone: venue.phone, environments: environments.length },
      createdAt: now,
    },
  }).catch(() => {});

  return { venue, environments };
});

/* ============================ 活动详情 ============================ */

route('GET', '/admin/activities', async ({ token }) => {
  const admin = await requireAdmin(token);
  requirePerm(admin, 'activity');
  const res = await col('activity').limit(50).get().catch(() => ({ data: [] }));
  const list = (res.data || [])
    .sort((a, b) => (a.sort || 0) - (b.sort || 0))
    .map((a) => ({
      id: a._id,
      title: a.title || '',
      subtitle: a.subtitle || '',
      dateText: a.dateText || '',
      tag: a.tag || '',
      content: a.content || '',
      imageUrl: a.imageUrl || '',
      bg: a.bg || '',
      sort: a.sort || 0,
      status: a.status === 1 ? 1 : 0,
    }));
  return { list, total: list.length };
});

route('PUT', '/admin/activities/:id', async ({ data, params, token }) => {
  const admin = await requireAdmin(token);
  requirePerm(admin, 'activity');

  const title = (data.title || '').trim();
  if (!title) throw new BizError(4001, '请填写活动标题');
  await safeText(title + ' ' + (data.subtitle || '') + ' ' + (data.content || ''));

  const patch = {
    title,
    subtitle: (data.subtitle || '').trim(),
    dateText: (data.dateText || '').trim(),
    tag: (data.tag || '').trim(),
    content: data.content || '',
    imageUrl: data.imageUrl || '',
    status: data.status === 0 ? 0 : 1,
    updatedAt: new Date(),
  };

  await col('activity').doc(params.id).update({ data: patch });

  await col('admin_operation_log').add({
    data: {
      adminId: admin._id,
      action: 'activity.update',
      targetType: 'activity',
      targetId: params.id,
      beforeJson: null,
      afterJson: { title: patch.title, tag: patch.tag, status: patch.status },
      createdAt: new Date(),
    },
  }).catch(() => {});

  return { id: params.id };
});

/* ============================ 教练 ============================ */

function teacherPayload(body) {
  const name = (body.name || '').trim();
  if (!name) throw new BizError(4001, '请填写教练姓名');

  const certifications = Array.isArray(body.certifications)
    ? body.certifications.filter(Boolean)
    : String(body.certifications || '')
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);

  const specialties = Array.isArray(body.specialties)
    ? body.specialties.filter(Boolean)
    : String(body.specialties || '')
        .split(/[，,、\s]+/)
        .map((s) => s.trim())
        .filter(Boolean);

  return {
    name,
    title: (body.title || '').trim(),
    intro: (body.intro || '').trim(),
    certifications,
    specialties,
    yearsExp: Number(body.yearsExp) || 0,
    avatarUrl: body.avatarUrl || '',
    coverUrl: body.coverUrl || '',
    isFeatured: body.isFeatured === false || body.isFeatured === 0 ? false : true,
    sort: Number(body.sort) || 0,
    status: body.status === 0 ? 0 : 1,
  };
}

route('GET', '/admin/teachers', async ({ token }) => {
  const admin = await requireAdmin(token);
  requirePerm(admin, 'teacher');
  const res = await col('teacher').limit(100).get().catch(() => ({ data: [] }));
  const list = (res.data || [])
    .sort((a, b) => (a.sort || 0) - (b.sort || 0))
    .map((t) => ({
      id: t._id,
      name: t.name,
      title: t.title || '',
      intro: t.intro || '',
      avatarUrl: t.avatarUrl || '',
      coverUrl: t.coverUrl || '',
      certifications: t.certifications || [],
      specialties: t.specialties || [],
      yearsExp: t.yearsExp || 0,
      isFeatured: t.isFeatured !== false,
      sort: t.sort || 0,
      status: t.status === 1 ? 1 : 0,
    }));
  return { list, total: list.length };
});

route('POST', '/admin/teachers', async ({ data, token }) => {
  const admin = await requireAdmin(token);
  requirePerm(admin, 'teacher');
  const payload = teacherPayload(data);
  await safeText(payload.name + ' ' + payload.title + ' ' + payload.intro);

  const now = new Date();
  const added = await col('teacher').add({
    data: { ...payload, createdAt: now, updatedAt: now },
  });

  await col('admin_operation_log').add({
    data: { adminId: admin._id, action: 'teacher.create', targetType: 'teacher', targetId: added._id, beforeJson: null, afterJson: payload, createdAt: now },
  }).catch(() => {});

  return { id: added._id };
});

route('PUT', '/admin/teachers/:id', async ({ data, params, token }) => {
  const admin = await requireAdmin(token);
  requirePerm(admin, 'teacher');
  const payload = teacherPayload(data);
  await safeText(payload.name + ' ' + payload.title + ' ' + payload.intro);

  const now = new Date();
  await col('teacher').doc(params.id).update({ data: { ...payload, updatedAt: now } });

  await col('admin_operation_log').add({
    data: { adminId: admin._id, action: 'teacher.update', targetType: 'teacher', targetId: params.id, beforeJson: null, afterJson: payload, createdAt: now },
  }).catch(() => {});

  return { id: params.id };
});

/**
 * 停用教练：有未来排课时不允许
 */
route('DELETE', '/admin/teachers/:id', async ({ params, token }) => {
  const admin = await requireAdmin(token);
  requirePerm(admin, 'teacher');
  const now = new Date();

  let doc = null;
  try {
    const r = await col('teacher').doc(params.id).get();
    doc = r.data;
  } catch (e) {
    doc = null;
  }
  if (!doc) throw new BizError(2001, '教练不存在');

  const res = await col('course')
    .where({ teacherId: params.id, startAt: _.gt(now) })
    .limit(100)
    .get()
    .catch(() => ({ data: [] }));
  const active = (res.data || []).filter((c) => c.status !== 2);
  if (active.length) {
    throw new BizError(4004, '该教练还有未开始的课程，请先调整排课');
  }

  // 历史课程回填老师名，避免删除后课表显示空白
  await col('course')
    .where({ teacherId: params.id })
    .update({ data: { teacherName: doc.name } })
    .catch(() => {});

  await col('teacher').doc(params.id).remove();

  await col('admin_operation_log').add({
    data: {
      adminId: admin._id,
      action: 'teacher.delete',
      targetType: 'teacher',
      targetId: params.id,
      beforeJson: { name: doc.name, title: doc.title },
      afterJson: null,
      createdAt: now,
    },
  }).catch(() => {});

  return { ok: true };
});
