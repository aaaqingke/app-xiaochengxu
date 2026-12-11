const { route } = require('../router');
const { col } = require('../lib/db');

async function readConfig(key, fallback) {
  try {
    const res = await col('sys_config').doc(key).get();
    if (res && res.data && res.data.value !== undefined) return res.data.value;
  } catch (e) {}
  return fallback;
}

route('GET', '/config/subscribe', async () => {
  const tpl = await readConfig('message_templates', {});
  return {
    // 模板 ID 在云开发控制台 / 小程序后台「订阅消息」里申请后填入
    remind: process.env.TPL_REMIND || tpl.remind || '',
    noshow: process.env.TPL_NOSHOW || tpl.noshow || '',
  };
});

route('GET', '/config/public', async () => {
  const rules = await readConfig('rules', {
    cancelDeadlineHours: 2,
    monthlyCancelLimit: 1,
    noShowGraceMinutes: 30,
  });
  const venue = await readConfig('venue_info', {
    name: 'ST Alive 普拉提工作室',
    address: '上海市静安区愚园路576弄',
    phone: '15601910296',
  });
  return { rules, venue };
});
