const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createPsnineProxy, resolvePage } = require('../server/psnineProxy.cjs');

function response() {
  return { headers: {}, setHeader(key, value) { this.headers[key] = value; }, end(body) { this.body = body; } };
}
function request(path, method = 'GET') {
  return { method, url: `/api/psnine?path=${encodeURIComponent(path)}`, headers: { cookie: 'private-session', authorization: 'private-token' } };
}

test('only permits public app pages on the fixed PSNine host', () => {
  for (const path of ['/', '/psnid/player', '/psnid/player/psngame?page=2&pf=ps5', '/psnid/player/comment', '/psngame/123?psnid=player', '/trophy/123']) {
    assert.equal(resolvePage(path)?.origin, 'https://www.psnine.com');
  }
  for (const path of ['', 'https://evil.example/', '//evil.example/', '/\\evil.example/', '/auth/user/logout', '/auth/user/checkUserInfo', '/Upload/file', '/#fragment']) {
    assert.equal(resolvePage(path), null, path);
  }
});

test('forwards the page and query without forwarding client credentials or upstream cookies', async () => {
  let captured;
  const proxy = createPsnineProxy({ fetchImpl: async (url, options) => {
    captured = { url, options };
    return new Response('<html>首页</html>', { headers: { 'Content-Type': 'text/html', 'Set-Cookie': 'secret' } });
  } });
  const res = response();
  await proxy(request('/psnid/player/psngame?page=2'), res, () => assert.fail('unexpected next'));
  assert.equal(captured.url, 'https://www.psnine.com/psnid/player/psngame?page=2');
  assert.equal(captured.options.redirect, 'manual');
  assert.equal(captured.options.headers.cookie, undefined);
  assert.equal(captured.options.headers.authorization, undefined);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body, '<html>首页</html>');
  assert.equal(res.headers['Set-Cookie'], undefined);
});

test('passes unrelated Metro requests through and rejects writes and invalid paths', async () => {
  const proxy = createPsnineProxy({ fetchImpl: () => assert.fail('must not fetch') });
  let passed = false;
  await proxy({ url: '/index.bundle', method: 'GET' }, response(), () => { passed = true; });
  assert.equal(passed, true);
  for (const [req, status] of [[request('/', 'POST'), 405], [request('//evil.example'), 400]]) {
    const res = response();
    await proxy(req, res, () => assert.fail('unexpected next'));
    assert.equal(res.statusCode, status);
  }
});

test('reports upstream errors, redirects, non-HTML responses and timeouts', async () => {
  const cases = [
    [async () => new Response('error', { status: 503 }), 502],
    [async () => new Response('', { status: 302, headers: { Location: 'https://evil.example/' } }), 502],
    [async () => new Response('{}', { headers: { 'Content-Type': 'application/json' } }), 502],
    [async () => { throw new Error('offline'); }, 502],
    [async () => { throw Object.assign(new Error('timeout'), { name: 'TimeoutError' }); }, 504],
  ];
  for (const [fetchImpl, status] of cases) {
    const res = response();
    await createPsnineProxy({ fetchImpl })(request('/'), res, () => assert.fail('unexpected next'));
    assert.equal(res.statusCode, status);
  }
});
