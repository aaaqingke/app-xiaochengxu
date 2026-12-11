const cloud = require('wx-server-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

const db = cloud.database();
const _ = db.command;

async function readRules() {
  try {
    const res = await db.collection('sys_config').doc('rules').get();
    if (res && res.data && res.data.value) return res.data.value;
  } catch (e) {}
  return {};
}

function formatTime(input) {
  const d = new Date(input);
  if (isNaN(d.getTime())) return '';
  const cst = new Date(d.getTime() + 8 * 3600 * 1000);
  const p = (n) => (n < 10 ? '0' + n : String(n));
  return (
    cst.getUTCFullYear() + '-' + p(cst.getUTCMonth() + 1) + '-' + p(cst.getUTCDate()) +
    ' ' + p(cst.getUTCHours()) + ':' + p(cst.getUTCMinutes())
  );
}

async function readTemplates() {
  try {
    const res = await db.collection('sys_config').doc('message_templates').get();
    if (res && res.data && res.data.value) return res.data.value;
  } catch (e) {}
  return {};
}

/**
 * 发送订阅消息；未配置模板或用户未授权时静默跳过
 */
async function sendSubscribe(openid, templateId, page, data) {
  if (!openid || !templateId) return false;
  try {
    await cloud.openapi.subscribeMessage.send({
      touser: openid,
      templateId,
      page: page || 'pages/mine/index',
      data,
      miniprogramState: process.env.MP_STATE || 'formal',
    });
    return true;
  } catch (e) {
    console.warn('[subscribe] send failed', e && (e.errCode || e.errMsg));
    return false;
  }
}

/**
 * 每 5 分钟扫描一次：
 * 课程结束时间 + 宽限期 < 当前时间，且预约仍为「待上课」→ 判定旷课
 * 课时不退，写违约记录；用固定 _id 保证幂等
 */
exports.main = async () => {
  const rules = await readRules();
  const tpl = await readTemplates();
  const remindTpl = process.env.TPL_REMIND || tpl.remind || '';
  const noshowTpl = process.env.TPL_NOSHOW || tpl.noshow || '';

  // ---------- 课前提醒：开课前 2 小时 ----------
  let reminded = 0;
  if (remindTpl) {
    const from = new Date(Date.now() + 115 * 60 * 1000);
    const to = new Date(Date.now() + 125 * 60 * 1000);
    const upcoming = await db
      .collection('booking')
      .where({ status: 1, startAt: _.and(_.gte(from), _.lt(to)) })
      .limit(100)
      .get()
      .catch(() => ({ data: [] }));

    for (const b of upcoming.data || []) {
      if (b.remindedAt) continue;
      const ok = await sendSubscribe(b.userOpenid || '', remindTpl, 'pages/mine/index', {
        thing1: { value: String(b.courseTitle || '').slice(0, 20) },
        time2: { value: formatTime(b.startAt) },
        thing3: { value: String(b.teacherName || '教练') },
      });
      if (ok) {
        reminded += 1;
        await db.collection('booking').doc(b._id).update({ data: { remindedAt: new Date() } }).catch(() => {});
      }
    }
  }

  const graceMinutes = Number(rules.noShowGraceMinutes || 30);
  const cutoff = new Date(Date.now() - graceMinutes * 60 * 1000);
  const now = new Date();

  const res = await db
    .collection('booking')
    .where({ status: 1, endAt: _.lt(cutoff) })
    .limit(100)
    .get()
    .catch(() => ({ data: [] }));

  let marked = 0;
  const list = res.data || [];

  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    const upd = await db
      .collection('booking')
      .where({ _id: b._id, status: 1 })
      .update({ data: { status: 4, updatedAt: now } });
    if (!upd.stats || upd.stats.updated !== 1) continue;

    marked += 1;

    await db
      .collection('violation_record')
      .doc('v_' + b._id)
      .set({
        data: {
          userId: b.userId,
          bookingId: b._id,
          courseId: b.courseId,
          type: 1,
          hoursForfeited: b.hoursConsumed || 0,
          occurredAt: now,
          status: 1,
          remark: '课后 ' + graceMinutes + ' 分钟未签到，系统判定旷课',
          createdAt: now,
        },
      })
      .catch(() => {});

    await db
      .collection('booking_lock')
      .doc(b.userId + '_' + b.courseId)
      .remove()
      .catch(() => {});

    // 未到店提醒（订阅消息）
    if (noshowTpl && b.userOpenid) {
      await sendSubscribe(b.userOpenid, noshowTpl, 'pages/mine/index', {
        thing1: { value: String(b.courseTitle || '').slice(0, 20) },
        time2: { value: formatTime(b.startAt) },
        thing3: { value: '未签到，课时已核销' },
      });
    }

    await db
      .collection('notification')
      .add({
        data: {
          userId: b.userId,
          type: 5,
          title: '课程未到店',
          content: '你预约的「' + b.courseTitle + '」未签到，本次课时已核销。',
          relatedType: 'booking',
          relatedId: b._id,
          channel: 1,
          sendStatus: 1,
          readAt: null,
          createdAt: now,
        },
      })
      .catch(() => {});
  }

  return { code: 0, message: 'ok', data: { scanned: list.length, marked, reminded, cutoff } };
};
