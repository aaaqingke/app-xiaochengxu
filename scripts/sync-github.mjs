import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const GIT_DIR = 'D:/deploy-tools/node_modules/isomorphic-git';
const git = require(GIT_DIR);
const http = require('D:/deploy-tools/node_modules/isomorphic-git/http/node');

const ARGS = process.argv.slice(2);
const DRY = ARGS.includes('--dry');
const ROOT = ARGS.find((a) => !a.startsWith('--')) || 'D:/st-alive-pilates';
const CFG = 'D:/deploy-tools/github.json';
const LAST = 'D:/deploy-tools/.last-push';
const LOG = 'D:/deploy-tools/sync.log';

function log(line) {
  const stamp = new Date().toISOString().replace('T', ' ').slice(0, 19);
  try {
    fs.appendFileSync(LOG, '[' + stamp + '] ' + line + '\n');
  } catch (e) {}
}

const SKIP_DIRS = new Set(['.git', 'node_modules', 'miniprogram_npm', '.dsh']);
const SKIP_FILES = new Set(['private.key', 'project.private.config.json']);

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.')) {
      if (e.isDirectory()) continue;
    }
    const p = path.join(dir, e.name);
    const rel = path.relative(ROOT, p).split(path.sep).join('/');
    if (e.isDirectory()) {
      if (SKIP_DIRS.has(e.name)) continue;
      walk(p, out);
    } else {
      if (SKIP_FILES.has(e.name)) continue;
      if (/\.(log|pem|key)$/i.test(e.name)) continue;
      out.push(rel);
    }
  }
  return out;
}

async function main() {
  const cfg = fs.existsSync(CFG) ? JSON.parse(fs.readFileSync(CFG, 'utf8')) : null;
  const branch = (cfg && cfg.branch) || 'main';

  const hasRepo = fs.existsSync(path.join(ROOT, '.git'));
  if (!hasRepo) {
    await git.init({ fs, dir: ROOT, defaultBranch: branch });
    console.log('init repo at', ROOT);
  }

  const files = walk(ROOT);
  for (const f of files) {
    await git.add({ fs, dir: ROOT, filepath: f });
  }

  let removed = 0;
  try {
    const st = await git.statusMatrix({ fs, dir: ROOT });
    for (const [filepath, , workdir] of st) {
      if (workdir === 0) {
        await git.remove({ fs, dir: ROOT, filepath });
        removed += 1;
      }
    }
  } catch (e) {}

  const st2 = await git.statusMatrix({ fs, dir: ROOT });
  const changed = st2.filter(([, head, work, stage]) => !(head === 1 && work === 1 && stage === 1));
  if (!changed.length && hasRepo) {
    log('无文件变更');
    if (!DRY) await maybePush(cfg, branch);
    return;
  }

  const stamp = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const sha = await git.commit({
    fs,
    dir: ROOT,
    message: 'chore: 自动同步 ' + stamp,
    author: { name: (cfg && cfg.author) || 'ST Alive Dev', email: (cfg && cfg.email) || 'dev@st-alive.local' },
  });
  console.log('commit', sha.slice(0, 7), '| files', files.length, '| removed', removed);

  log('提交 ' + sha.slice(0, 7) + ' 文件 ' + files.length);

  if (DRY) {
    console.log('[dry] 不推送');
    return;
  }
  if (!cfg || !cfg.url) {
    log('缺少远程配置');
    return;
  }
  await maybePush(cfg, branch);
}

async function maybePush(cfg, branch) {
  const head = await git.resolveRef({ fs, dir: ROOT, ref: 'HEAD' });
  const last = fs.existsSync(LAST) ? fs.readFileSync(LAST, 'utf8').trim() : '';
  if (head === last) {
    log('已是最新 ' + head.slice(0, 7));
    return;
  }
  await push(cfg, branch);
  fs.writeFileSync(LAST, head, 'utf8');
  log('推送成功 ' + head.slice(0, 7));
}

async function push(cfg, branch) {
  if (!cfg.token) {
    console.log('未配置 token，跳过推送（请在 D:/deploy-tools/github.json 填入 token）');
    return;
  }
  const res = await git.push({
    fs,
    http,
    dir: ROOT,
    url: cfg.url,
    ref: branch,
    onAuth: () => ({ username: cfg.username || 'x-access-token', password: cfg.token }),
  });
  console.log('push:', JSON.stringify(res.ok ? 'ok' : res.error || res));
}

main().catch((e) => {
  console.error('SYNC FAIL', e && (e.message || e));
  process.exit(1);
});
