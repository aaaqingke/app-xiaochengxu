const crypto = require('crypto');

// 生产环境请配置 PHONE_KEY，密钥变更后旧数据不可解密
const SECRET = process.env.PHONE_KEY || 'st-alive-phone-key-please-change';
const KEY = crypto.createHash('sha256').update(SECRET).digest();

function encrypt(text) {
  if (!text) return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  const enc = Buffer.concat([cipher.update(String(text), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString('base64');
}

function decrypt(payload) {
  if (!payload) return '';
  try {
    const buf = Buffer.from(payload, 'base64');
    const iv = buf.slice(0, 12);
    const tag = buf.slice(12, 28);
    const enc = buf.slice(28);
    const decipher = crypto.createDecipheriv('aes-256-gcm', KEY, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8');
  } catch (e) {
    return '';
  }
}

function mask(phone) {
  if (!phone) return '';
  return String(phone).replace(/^(\d{3})\d{4}(\d{4})$/, '$1****$2');
}

function hash(phone) {
  return crypto.createHash('sha256').update(String(phone)).digest('hex');
}

module.exports = { encrypt, decrypt, mask, hash };
