const { BizError } = require('./lib/error');

const routes = [];

/**
 * 注册路由
 * @param {'GET'|'POST'|'PUT'|'DELETE'} method
 * @param {string} pattern 形如 /bookings/:id
 * @param {Function} handler
 */
function route(method, pattern, handler) {
  const keys = [];
  const source = pattern.replace(/:[^/]+/g, (m) => {
    keys.push(m.slice(1));
    return '([^/]+)';
  });
  routes.push({
    method: method.toUpperCase(),
    regex: new RegExp('^' + source + '$'),
    keys,
    handler,
  });
}

async function dispatch(event, ctx) {
  const method = (event.method || 'GET').toUpperCase();
  const path = (event.path || '/').split('?')[0];
  for (let i = 0; i < routes.length; i++) {
    const r = routes[i];
    if (r.method !== method) continue;
    const matched = r.regex.exec(path);
    if (!matched) continue;
    const params = {};
    r.keys.forEach((key, idx) => {
      params[key] = decodeURIComponent(matched[idx + 1]);
    });
    return r.handler({ data: event.data || {}, params, ctx, token: event.token });
  }
  throw new BizError(404, '接口不存在: ' + method + ' ' + path);
}

module.exports = { route, dispatch };
