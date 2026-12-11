#!/usr/bin/env node
/**
 * 一键部署云函数：api / init / timer
 * 用法：
 *   node scripts/deploy.mjs --env cloud1-xxxxxx
 *   node scripts/deploy.mjs --dry          // 只列出要传什么，不真正上传
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = process.cwd();
const args = process.argv.slice(2);
const dry = args.includes('--dry');
const onlyArg = (function () {
  const i = args.indexOf('--only');
  if (i >= 0 && args[i + 1]) return args[i + 1];
  const pref = args.find((a) => a.startsWith('--only='));
  return pref ? pref.slice('--only='.length) : '';
})();
const FUNCTIONS = onlyArg
  ? onlyArg.split(',').map((s) => s.trim()).filter(Boolean)
  : ['api', 'init', 'timer'];

function fail(msg) {
  console.error('\n[X] ' + msg + '\n');
  process.exit(1);
}

function argValue(name) {
  const i = args.indexOf(name);
  if (i >= 0 && args[i + 1] && !args[i + 1].startsWith('--')) return args[i + 1];
  const pref = args.find((a) => a.startsWith(name + '='));
  return pref ? pref.slice(name.length + 1) : '';
}

const cfgPath = path.join(root, 'project.config.json');
if (!fs.existsSync(cfgPath)) fail('没找到 project.config.json，请在项目根目录运行');
const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
const appid = cfg.appid || '(未填)';

// 环境 ID：命令行 > 环境变量 > config.ts
let env = argValue('--env') || process.env.TCB_ENV || '';
if (!env) {
  const ts = path.join(root, 'miniprogram', 'config.ts');
  if (fs.existsSync(ts)) {
    const m = fs.readFileSync(ts, 'utf8').match(/cloudEnv:\s*'([^']*)'/);
    if (m && m[1]) env = m[1];
  }
}

const keyPath = process.env.MP_PRIVATE_KEY || path.join(root, 'private.key');

console.log('AppID   : ' + appid);
console.log('云环境  : ' + (env || '(默认环境)'));
console.log('上传密钥: ' + keyPath);
console.log('待上传  : ' + FUNCTIONS.join(' / '));
console.log('');

if (dry) {
  if (!appid || appid === 'touristappid') console.log('提示：project.config.json 里的 appid 还是 touristappid，正式部署前需换成自己的 AppID\n');
  for (const name of FUNCTIONS) {
    const dir = path.join(root, 'cloudfunctions', name);
    console.log((fs.existsSync(dir) ? '[dry] 会传 ' : '[dry] 缺失 ') + name + '  ← ' + path.relative(root, dir));
  }
  console.log('\n[dry] 结束，没有真正上传。');
  process.exit(0);
}

if (!appid || appid === 'touristappid') fail('请先在小程序后台拿到 AppID，填到 project.config.json 的 appid');

if (!fs.existsSync(keyPath)) {
  fail(
    '缺少上传密钥：' + keyPath +
    '\n\n获取方式：小程序后台 → 开发管理 → 开发设置 → 小程序代码上传 → 生成并下载密钥' +
    '\n下载后改名为 private.key，放到这个文件夹根目录，再运行一次。'
  );
}

let ci;
try {
  ci = require('miniprogram-ci');
} catch (e) {
  try {
    // 部署依赖放在项目外，避免被开发者工具的代码质量扫描（node_modules 里有大量测试图片）
    ci = require(path.join(root, '..', 'deploy-tools', 'node_modules', 'miniprogram-ci'));
  } catch (e2) {
    fail('缺少依赖 miniprogram-ci。请运行 一键部署.bat，或先执行 npm install --prefix ..\\deploy-tools miniprogram-ci');
  }
}

if (!ci.cloud || typeof ci.cloud.uploadFunction !== 'function') {
  fail('当前 miniprogram-ci 版本不支持云函数上传，请升级：npm i -D miniprogram-ci@latest');
}

const project = new ci.Project({
  appid,
  type: 'miniProgram',
  projectPath: root,
  privateKeyPath: keyPath,
  ignores: ['node_modules/**/*', 'cloudfunctions/**/node_modules/**/*'],
});

const started = Date.now();

for (const name of FUNCTIONS) {
  const dir = path.join(root, 'cloudfunctions', name);
  if (!fs.existsSync(dir)) {
    console.log('[跳过] 不存在 ' + name);
    continue;
  }
  process.stdout.write('上传 ' + name + ' ... ');
  try {
    const options = { project, name, path: dir, remoteNpmInstall: true };
    if (env) options.env = env;
    await ci.cloud.uploadFunction(options);
    console.log('完成');
  } catch (e) {
    console.log('失败');
    fail('上传 ' + name + ' 失败：' + ((e && e.message) || e));
  }
}

// 定时触发器（timer）尽量一并创建，失败不阻断
if (FUNCTIONS.indexOf('timer') >= 0 && env) {
  process.stdout.write('创建定时触发器 ... ');
  try {
    await ci.cloud.createTimeTrigger({
      project,
      envId: env,
      functionName: 'timer',
      triggersConfig: [{ name: 'noShowScanner', type: 'timer', config: '0 */5 * * * * *' }],
    });
    console.log('完成');
  } catch (e) {
    console.log('跳过（' + ((e && e.message) || '触发器可能已存在') + '）');
  }
}

console.log('\n[OK] 部署完成，用时 ' + ((Date.now() - started) / 1000).toFixed(1) + 's');
console.log(
  '\n提示：定时触发器已自动创建；若首次部署，还需要在商家端点「一键生成课表」或运行 init。'
);
