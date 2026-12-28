// Test-only contract model derived from the public auth.js and user-menu HTML.
// These fake credentials and cookies are never sent to the real website.
const http = require('node:http');
http.createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  const send = (status, text, headers = {}) => { res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', ...headers }); res.end(text); };
  if (path === '/auth/user/login') return send(200, '<form></form>', { 'Set-Cookie': 'psnine_seed=seed; Domain=www.psnine.com; Path=/; Secure; HttpOnly' });
  if (path === '/auth/user/checkUserInfo' && req.method === 'POST') {
    const body = typeof req.body === 'object' ? req.body : Object.fromEntries(new URLSearchParams(req.body || ''));
    if (body.username === 'unavailable') return send(503, 'unavailable');
    if (body.username === 'slow') { await new Promise(resolve => setTimeout(resolve, 300)); return send(503, 'timeout'); }
    if (body.username === 'migration') return send(200, JSON.stringify({ code: 1, ticket: 'FAKE-TICKET' }));
    if (body.username !== 'test-player' || body.pass !== 'TEST-ONLY-PASSWORD' || !req.headers.cookie?.includes('psnine_seed=seed')) return send(200, '用户名或密码错误');
    await pm.state.set('psnine.active', true);
    return send(200, '2', { 'Set-Cookie': 'psnine_test=valid; Domain=www.psnine.com; Path=/; Secure; HttpOnly; Max-Age=3600' });
  }
  if (path === '/') {
    const active = await pm.state.get('psnine.active');
    return send(200, active && req.headers.cookie?.includes('psnine_test=valid')
      ? '<header><button class="auth-user"><span class="name">Test Player</span></button><nav class="user-menu-list"><a href="https://www.psnine.com/psnid/test-player">个人主页</a><a href="/sign/out">退出</a></nav></header>'
      : '<header><a href="/auth/user/login">登录</a></header>');
  }
  if (path === '/sign/out') {
    await pm.state.set('psnine.active', false);
    return send(302, '', { Location: '/', 'Set-Cookie': 'psnine_test=; Path=/; Max-Age=0' });
  }
  return send(501, 'Not modeled');
}).listen(process.env.PORT || 4507);
