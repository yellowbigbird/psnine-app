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
  if (path === '/trophy/20544002' || path === '/topic/123') {
    const active = await pm.state.get('psnine.active') && req.headers.cookie?.includes('psnine_test=valid');
    const comments = await pm.state.get('psnine.comments') || [];
    return send(200, `<header>${active ? '<button class="auth-user"><span class="name">Test Player</span></button><nav class="user-menu-list"><a href="/psnid/test-player">主页</a></nav>' : '<a href="/auth/user/login">登录</a>'}</header>
      <div class="box"><h1>测试奖杯</h1><em>模拟环境，评论仅保存在本地</em></div>
      <ul class="list"><li><div class="ml64"><div class="meta"><a class="psnnode">Test Player</a></div><div class="content">已有心得</div><div class="meta"><span class="r"><a onclick="getcomson(this,'123');">评论</a></span><span>2026-10-30 10:05</span></div></div>${active ? '<form class="comson"><textarea name="content"></textarea><input type="hidden" name="id" value="123"></form>' : ''}</li>
      ${comments.map(c => '<li><div class="meta"><a class="psnnode">Test Player</a></div><div class="content">' + c + '</div><div class="meta"><span>2026-10-30 10:06</span></div></li>').join('')}</ul>
      ${active ? '<form><input type="hidden" name="type" value="trophy"><input type="hidden" name="param" value="20544002"><textarea name="content"></textarea><button onclick="setcomment(this)">评论</button></form>' : ''}`);
  }
  if (path === '/set/comment/ajax' || path === '/set/comson/ajax') {
    if (!await pm.state.get('psnine.active') || !req.headers.cookie?.includes('psnine_test=valid')) return send(401, '请登录');
    const body = typeof req.body === 'object' ? req.body : Object.fromEntries(new URLSearchParams(req.body || ''));
    if (body.content === 'DENY') return send(403, '请先绑定手机号');
    if (path === '/set/comment/ajax' && (body.type !== 'trophy' || body.param !== '20544002')) return send(400, 'bad form');
    if (path === '/set/comson/ajax' && body.id !== '123') return send(400, 'bad parent');
    const key = path === '/set/comment/ajax' ? 'psnine.comments' : 'psnine.replies';
    const items = await pm.state.get(key) || [];
    items.push(body.content);
    await pm.state.set(key, items);
    if (body.content === 'LOST') await new Promise(resolve => setTimeout(resolve, 2500));
    return send(200, '<li><div class="content">' + body.content + '</div></li>');
  }
  if (path === '/get/comson') {
    const replies = await pm.state.get('psnine.replies') || [];
    return send(200, replies.map(text => '<li>' + text + '</li>').join(''));
  }
  if (path === '/sign/out') {
    await pm.state.set('psnine.active', false);
    return send(302, '', { Location: '/', 'Set-Cookie': 'psnine_test=; Path=/; Max-Age=0' });
  }
  return send(501, 'Not modeled');
}).listen(process.env.PORT || 4507);
