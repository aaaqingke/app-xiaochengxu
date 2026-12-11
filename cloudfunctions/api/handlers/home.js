const { route } = require('../router');
const { col } = require('../lib/db');

const AVATAR_BGS = [
  'linear-gradient(135deg,#D9D2C6,#B9AE9C)',
  'linear-gradient(135deg,#CFD6CC,#A8B5A6)',
  'linear-gradient(135deg,#DCD3D1,#BFA9A6)',
  'linear-gradient(135deg,#D8D3C9,#B7B1A4)',
];

async function readConfig(key, fallback) {
  try {
    const res = await col('sys_config').doc(key).get();
    if (res && res.data && res.data.value !== undefined) return res.data.value;
  } catch (e) {}
  return fallback;
}

route('GET', '/home', async () => {
  const statusRes = await col('sys_config').doc('shop_status').get().catch(() => null);
  const shopStatus = (statusRes && statusRes.data && statusRes.data.value) || { open: true, hours: '09:00 - 21:00', notice: '' };

  const venue = await readConfig('venue_info', null);
  const environments = await readConfig('environments', []);

  // 说明：不在查询里 orderBy，避免依赖复合索引；统一在内存中排序
  const [bannerRes, teacherRes, activityRes] = await Promise.all([
    col('banner').where({ status: 1 }).limit(5).get().catch(() => ({ data: [] })),
    col('teacher').where({ status: 1 }).limit(20).get().catch(() => ({ data: [] })),
    col('activity').where({ status: 1 }).limit(10).get().catch(() => ({ data: [] })),
  ]);

  const bySort = (a, b) => (a.sort || 0) - (b.sort || 0);
  const now = Date.now();

  const banners = (bannerRes.data || [])
    .filter((b) => {
      const start = b.startAt ? new Date(b.startAt).getTime() : 0;
      const end = b.endAt ? new Date(b.endAt).getTime() + 86399999 : Infinity;
      return now >= start && now <= end;
    })
    .sort(bySort)
    .map((b) => ({
    id: b._id,
    title: b.title,
    subtitle: b.subtitle,
    imageUrl: b.imageUrl || '',
    bg: b.bg || AVATAR_BGS[0],
    linkType: b.linkType || 'none',
    linkValue: b.linkValue || '',
  }));

  const teachers = (teacherRes.data || [])
    .sort(bySort)
    .filter((t) => t.isFeatured !== false)
    .map((t, i) => ({
      id: t._id,
      name: t.name,
      initial: (t.name || '').slice(0, 1).toUpperCase(),
      avatarUrl: t.avatarUrl || '',
      title: t.title || '',
      certLine: (t.certifications && t.certifications[0]) || t.title || '',
      bg: AVATAR_BGS[i % AVATAR_BGS.length],
    }));

  const activities = (activityRes.data || []).sort(bySort).map((a) => ({
    id: a._id,
    title: a.title,
    dateText: a.dateText || '',
    tag: a.tag || '',
    imageUrl: a.imageUrl || '',
    bg: a.bg || AVATAR_BGS[1],
  }));

  return {
    shopStatus,
    banners,
    venue,
    teachers,
    environments: environments.map((e, i) => ({
      id: 'env_' + i,
      caption: e.caption || '',
      imageUrl: e.imageUrl || '',
      bg: e.bg || AVATAR_BGS[i % AVATAR_BGS.length],
    })),
    activities,
  };
});

route('GET', '/activities/:id', async ({ params }) => {
  let res;
  try {
    res = await col('activity').doc(params.id).get();
  } catch (e) {
    res = null;
  }
  if (!res || !res.data) return null;
  const a = res.data;
  return {
    id: a._id,
    title: a.title,
    subtitle: a.subtitle || '',
    dateText: a.dateText || '',
    tag: a.tag || '',
    imageUrl: a.imageUrl || '',
    bg: a.bg || '',
    content: a.content || '',
    ctaText: a.ctaText || '',
  };
});

route('GET', '/teachers', async () => {
  const res = await col('teacher').where({ status: 1 }).limit(50).get().catch(() => ({ data: [] }));
  const list = (res.data || [])
    .sort((a, b) => (a.sort || 0) - (b.sort || 0))
    .map((t) => ({ id: t._id, name: t.name }));
  return { list };
});

route('GET', '/teachers/:id', async ({ params }) => {
  let res;
  try {
    res = await col('teacher').doc(params.id).get();
  } catch (e) {
    res = null;
  }
  if (!res || !res.data) return null;
  const t = res.data;
  return {
    id: t._id,
    name: t.name,
    title: t.title || '',
    avatarUrl: t.avatarUrl || '',
    coverUrl: t.coverUrl || '',
    intro: t.intro || '',
    certifications: t.certifications || [],
    specialties: t.specialties || [],
    yearsExp: t.yearsExp || 0,
  };
});
