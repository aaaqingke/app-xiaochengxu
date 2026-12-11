const crypto = require('crypto');

// 生产环境请在云函数环境变量中配置 TOKEN_SECRET
const SECRET = process.env.TOKEN_SECRET || 'st-alive-dev-secret-please-change';
const TTL = 7 * 24 * 3600 * 1000;

function base64url(buf) {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function sign(payload) {
  const body = base64url(Buffer.from(JSON.stringify({ ...payload, exp: Date.now() + TTL })));
  const sig = base64url(crypto.createHmac('sha256', SECRET).update(body).digest());
  return body + '.' + sig;
}

function verify(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const body = parts[0];
  const sig = parts[1];
  const expect = base64url(crypto.createHmac('sha256', SECRET).update(body).digest());
  if (expect !== sig) return null;
  try {
    const payload = JSON.parse(Buffer.from(body.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString());
    if (!payload.exp || payload.exp < Date.now()) return null;
    return payload;
  } catch (e) {
    return null;
  }
}

module.exports = { sign, verify, TTL };
