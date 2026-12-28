const { randomBytes } = require('node:crypto');
const { cookieHeader, mergeCookies } = require('../lib/auth/cookies.cjs');
const { checkedIdentity, loginResult } = require('../lib/auth/protocol.cjs');
const { submitReply, ReplyError } = require('../lib/discussion/protocol.cjs');
const ROOT = 'https://www.psnine.com';
const TTL = 7 * 24 * 60 * 60 * 1000;
const SESSION = 'psnine_app_session';

function createAuth({ fetchImpl = fetch, timeoutMs = 15000 } = {}) {
  const sessions = new Map();
  function session(req) {
    const token = (req.headers.cookie || '').split(';').map(s => s.trim()).find(s => s.startsWith(SESSION + '='))?.slice(SESSION.length + 1);
    const entry = sessions.get(token);
    if (!entry || entry.expires < Date.now()) { sessions.delete(token); return null; }
    return { token, ...entry };
  }
  async function upstream(path, jar, options = {}, deadline = Date.now() + timeoutMs) {
    const url = ROOT + path;
    const response = await fetchImpl(url, {
      ...options, redirect: 'manual', signal: AbortSignal.timeout(Math.max(1, deadline - Date.now())),
      headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'text/html', ...options.headers, Cookie: cookieHeader(jar, url) },
    });
    const updated = mergeCookies(jar, response.headers.get('set-cookie') || '', url);
    jar.splice(0, jar.length, ...updated);
    return response;
  }
  async function home(jar, deadline) {
    const response = await upstream('/', jar, {}, deadline);
    if (!response.ok) throw new Error('upstream');
    return checkedIdentity(await response.text());
  }
  const expire = res => res.setHeader('Set-Cookie', `${SESSION}=; Path=/api; HttpOnly; SameSite=Strict; Max-Age=0`);
  async function middleware(req, res, next) {
    const path = new URL(req.url, 'http://localhost').pathname;
    if (!['/api/auth/login', '/api/auth/session', '/api/auth/logout', '/api/auth/reply'].includes(path)) return next();
    const send = (status, data) => { res.statusCode = status; res.end(JSON.stringify(data)); };
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const expectedMethod = path.endsWith('/session') ? 'GET' : 'POST';
    if (req.method !== expectedMethod) { res.setHeader('Allow', expectedMethod); return send(405, { message: '请求方式不支持' }); }
    if (req.method === 'POST') {
      try {
        if (new URL(req.headers.origin).host !== req.headers.host || !['http:', 'https:'].includes(new URL(req.headers.origin).protocol)) throw new Error();
      } catch { return send(403, { message: '请求来源无效' }); }
      if (!req.headers['content-type']?.startsWith('application/json')) return send(415, { message: '需要 JSON 请求' });
    }
    const current = session(req);
    const deadline = Date.now() + timeoutMs;
    try {
      if (path.endsWith('/session')) {
        if (!current) { expire(res); return send(200, { user: null }); }
        const user = await home(current.jar, deadline);
        if (!user) { sessions.delete(current.token); expire(res); }
        return send(200, { user });
      }
      if (path.endsWith('/logout')) {
        if (current) {
          sessions.delete(current.token);
          try { await upstream('/sign/out', current.jar); } catch { /* local session is always revoked */ }
        }
        expire(res);
        return send(200, { user: null });
      }
      let raw = '';
      for await (const chunk of req) {
        raw += chunk;
        if (Buffer.byteLength(raw) > (path.endsWith('/reply') ? 65536 : 8192)) return send(413, { message: '请求内容过长' });
      }
      let body;
      try { body = JSON.parse(raw); } catch { return send(400, { message: '请求格式错误' }); }
      if (path.endsWith('/reply')) {
        if (!current) return send(401, { message: '请先登录再回复' });
        await submitReply(body, (target, options) => upstream(target, current.jar, options, deadline));
        return send(200, { ok: true });
      }
      if (typeof body?.username !== 'string' || typeof body?.password !== 'string' || !body.username.trim() || !body.password || body.username.length > 128 || body.password.length > 1024) return send(400, { message: '请输入有效的用户名和密码' });
      const jar = [];
      const init = await upstream('/auth/user/login', jar, {}, deadline);
      if (!init.ok) throw new Error('upstream');
      await init.text();
      const login = await upstream('/auth/user/checkUserInfo', jar, {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: ROOT, Referer: ROOT + '/auth/user/login' },
        body: new URLSearchParams({ username: body.username.trim(), pass: body.password }).toString(),
      }, deadline);
      if (!login.ok) throw new Error('upstream');
      const result = loginResult(await login.text());
      if (!result.ok) return send(result.code === 'MIGRATION_REQUIRED' ? 409 : 401, result);
      const user = await home(jar, deadline);
      if (!user) return send(502, { message: '未能确认登录状态，请重试' });
      if (current) sessions.delete(current.token);
      for (const [token, entry] of sessions) if (entry.expires < Date.now()) sessions.delete(token);
      if (sessions.size >= 1000) sessions.delete(sessions.keys().next().value);
      const token = randomBytes(32).toString('hex');
      sessions.set(token, { jar, expires: Date.now() + TTL });
      const secure = req.socket?.encrypted ? '; Secure' : '';
      res.setHeader('Set-Cookie', `${SESSION}=${token}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${TTL / 1000}${secure}`);
      return send(200, { user });
    } catch (error) {
      if (error instanceof ReplyError) return send(error.status, { message: error.message });
      if (path.endsWith('/reply')) return send(502, { message: '未能确认发布结果，请先刷新评论再决定是否重试' });
      return send(502, { message: '暂时无法连接 PSNine，请稍后重试' });
    }
  }
  return {
    middleware,
    cookieFor(req, target) { const current = session(req); return current ? cookieHeader(current.jar, target) : ''; },
    capture(req, response, target) {
      const current = session(req);
      if (current) {
        const jar = mergeCookies(current.jar, response.headers.get('set-cookie') || '', target);
        current.jar.splice(0, current.jar.length, ...jar);
      }
    },
  };
}
module.exports = { createAuth };
