const { route } = require('../router');
const { col, db, _ } = require('../lib/db');
const { requireUser } = require('../lib/auth');
const { BizError } = require('../lib/error');

const ROOMS = ['四明别墅教室', '愚园坊教室'];
const HOURS = [];
for (let h = 9; h <= 21; h++) HOURS.push(h);

function pad(n) {
  return n < 10 ? '0' + n : String(n);
}

function todayCST() {
  const d = new Date(Date.now() + 8 * 3600 * 1000);
  return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
}

function at(date, hour) {
  return new Date(date + 'T' + pad(hour) + ':00:00+08:00');
}

function slotId(room, date, hour) {
  return room + '_' + date + '_' + hour;
}

async function ensureSlots(room, date) {
  for (const h of HOURS) {
    const id = slotId(room, date, h);
    const exist = await col('space_slot').doc(id).get().catch(() => null);
    if (!exist || !exist.data) {
      await col('space_slot')
        .doc(id)
        .set({
          data: {
            room,
            date,
            hour: h,
            startAt: at(date, h),
            endAt: at(date, h + 1),
            status: 1,
            bookingId: '',
            updatedAt: new Date(),
          },
        })
        .catch(() => {});
    }
  }
}

route('GET', '/space/slots', async ({ data, token }) => {
  const date = String(data.date || todayCST());
  const room = ROOMS.indexOf(data.room) >= 0 ? data.room : ROOMS[0];

  await ensureSlots(room, date);

  const res = await col('space_slot').where({ room, date }).limit(50).get().catch(() => ({ data: [] }));
  const rows = (res.data || []).sort((a, b) => a.hour - b.hour);

  let mine = {};
  if (token) {
    const user = await requireUser(token).catch(() => null);
    if (user) {
      const bs = await col('space_booking')
        .where({ userId: user._id, date, status: 1 })
        .limit(20)
        .get()
        .catch(() => ({ data: [] }));
      (bs.data || []).forEach((b) => (b.hours || []).forEach((h) => (mine[h] = b._id)));
    }
  }

  return {
    date,
    room,
    rooms: ROOMS,
    hours: HOURS,
    list: rows.map((s) => ({
      hour: s.hour,
      timeText: pad(s.hour) + ':00-' + pad(s.hour + 1) + ':00',
      status: mine[s.hour] ? 'mine' : s.status === 1 ? 'free' : s.status === 2 ? 'taken' : 'closed',
      bookingId: mine[s.hour] || '',
      past: new Date(s.startAt).getTime() <= Date.now(),
    })),
  };
});

route('POST', '/space/book', async ({ data, token }) => {
  const user = await requireUser(token);
  const date = String(data.date || '');
  const room = ROOMS.indexOf(data.room) >= 0 ? data.room : '';
  const hours = Array.isArray(data.hours) ? data.hours.map(Number).sort((a, b) => a - b) : [];

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new BizError(4001, '请选择日期');
  if (!room) throw new BizError(4001, '请选择场地');
  if (!hours.length) throw new BizError(4001, '请选择时段');
  if (hours.some((h) => HOURS.indexOf(h) < 0)) throw new BizError(4001, '时段不合法');

  for (let i = 1; i < hours.length; i++) {
    if (hours[i] - hours[i - 1] !== 1) throw new BizError(4001, '请选择连续时段');
  }

  const startAt = at(date, hours[0]);
  if (startAt.getTime() <= Date.now()) throw new BizError(2003, '该时段已开始，无法预约');

  const statusRes = await col('sys_config').doc('shop_status').get().catch(() => null);
  const shopStatus = (statusRes && statusRes.data && statusRes.data.value) || { open: true };
  if (shopStatus.open === false) throw new BizError(2010, '门店暂停营业，暂时无法预约');

  await ensureSlots(room, date);

  const cost = hours.length;

  // 幂等
  if (data.idempotencyKey) {
    const dup = await col('space_booking')
      .where({ userId: user._id, idempotencyKey: data.idempotencyKey })
      .limit(1)
      .get()
      .catch(() => ({ data: [] }));
    if (dup.data && dup.data[0]) return { id: dup.data[0]._id };
  }

  // 扣课时
  const hourRes = await col('user')
    .where({ _id: user._id, remainingHours: _.gte(cost) })
    .update({ data: { remainingHours: _.inc(-cost), updatedAt: new Date() } });
  if (!hourRes.stats || hourRes.stats.updated !== 1) throw new BizError(2005, '课时不足，请联系门店充值');

  // 锁时段
  const locked = [];
  for (const h of hours) {
    const id = slotId(room, date, h);
    const upd = await col('space_slot')
      .where({ _id: id, status: 1 })
      .update({ data: { status: 2, updatedAt: new Date() } });
    if (!upd.stats || upd.stats.updated !== 1) {
      for (const l of locked) {
        await col('space_slot').doc(l).update({ data: { status: 1 } }).catch(() => {});
      }
      await col('user').doc(user._id).update({ data: { remainingHours: _.inc(cost) } }).catch(() => {});
      throw new BizError(2002, '手慢了，该时段刚被订走');
    }
    locked.push(id);
  }

  const booking = await col('space_booking').add({
    data: {
      userId: user._id,
      room,
      date,
      hours,
      startAt,
      endAt: at(date, hours[hours.length - 1] + 1),
      timeText: pad(hours[0]) + ':00-' + pad(hours[hours.length - 1] + 1) + ':00',
      hoursConsumed: cost,
      status: 1,
      idempotencyKey: data.idempotencyKey || '',
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  });

  for (const id of locked) {
    await col('space_slot').doc(id).update({ data: { bookingId: booking._id } }).catch(() => {});
  }

  const fresh = await col('user').doc(user._id).get().catch(() => null);
  const after = fresh && fresh.data ? fresh.data.remainingHours : 0;
  await col('hour_ledger').add({
    data: {
      userId: user._id,
      changeType: 2,
      changeHours: -cost,
      balanceBefore: after + cost,
      balanceAfter: after,
      bizType: 'space',
      bizId: booking._id,
      remark: '场地预约 ' + date + ' ' + room,
      operatorType: 1,
      operatorId: user._id,
      createdAt: new Date(),
    },
  }).catch(() => {});

  return { id: booking._id, hours: cost };
});

route('POST', '/space/cancel', async ({ data, token }) => {
  const user = await requireUser(token);
  const id = String(data.bookingId || '');
  const one = await col('space_booking').doc(id).get().catch(() => null);
  if (!one || !one.data) throw new BizError(2008, '预约不存在');
  const b = one.data;
  if (b.userId !== user._id) throw new BizError(3003, '无权操作');
  if (b.status !== 1) throw new BizError(2009, '该预约已处理');

  if (new Date(b.startAt).getTime() - Date.now() < 2 * 3600 * 1000) {
    throw new BizError(2003, '开课前 2 小时内不可取消');
  }

  await col('space_booking').doc(id).update({ data: { status: 2, cancelledAt: new Date() } });
  for (const h of b.hours || []) {
    await col('space_slot').doc(slotId(b.room, b.date, h)).update({ data: { status: 1, bookingId: '' } }).catch(() => {});
  }
  await col('user').doc(user._id).update({ data: { remainingHours: _.inc(b.hoursConsumed) } }).catch(() => {});

  return { ok: true, refunded: b.hoursConsumed };
});
