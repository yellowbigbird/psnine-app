// Run with: postman simulation run postman/simulations/psnine-auth.sim.yaml --port 4507 --no-history
// Then: node tests/auth.simulation.cjs
const assert = require('node:assert/strict');
const http = require('node:http');
const { createAuth } = require('../server/auth.cjs');
const simulation = process.env.PSNINE_SIMULATION_URL || 'http://127.0.0.1:4507/psnine';
const routedFetch = (url, options) => fetch(simulation + new URL(url).pathname + new URL(url).search, options);
const auth = createAuth({ fetchImpl: routedFetch, timeoutMs: 2000 });
const server = http.createServer((req, res) => auth.middleware(req, res, () => { res.statusCode = 404; res.end(); }));
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const request = (action, body, cookie = '') => fetch(`${base}/api/auth/${action}`, { method: body ? 'POST' : 'GET', headers: { Origin: base, 'Content-Type': 'application/json', Cookie: cookie }, ...(body ? { body: JSON.stringify(body) } : {}) });
  try {
    assert.equal((await (await request('session')).json()).user, null);
    const invalid = await request('login', { username: 'wrong', password: 'TEST-ONLY-PASSWORD' });
    assert.equal(invalid.status, 401);
    assert.equal(invalid.headers.get('set-cookie'), null);
    const migration = await request('login', { username: 'migration', password: 'TEST-ONLY-PASSWORD' });
    assert.equal(migration.status, 409);
    assert.equal((await migration.json()).code, 'MIGRATION_REQUIRED');
    const outage = await request('login', { username: 'unavailable', password: 'TEST-ONLY-PASSWORD' });
    assert.equal(outage.status, 502);
    const signed = await request('login', { username: 'test-player', password: 'TEST-ONLY-PASSWORD' });
    assert.equal(signed.status, 200);
    assert.equal((await signed.json()).user.username, 'test-player');
    const setCookie = signed.headers.get('set-cookie');
    assert.match(setCookie, /HttpOnly/);
    assert.match(setCookie, /SameSite=Strict/);
    assert.ok(!setCookie.includes('psnine_test'));
    const cookie = setCookie.split(';')[0];
    assert.equal((await (await request('session', null, cookie)).json()).user.username, 'test-player');
    assert.equal((await (await request('session')).json()).user, null, 'another browser remains signed out');
    const crossOrigin = await fetch(`${base}/api/auth/logout`, { method:'POST',headers:{Origin:'https://evil.example','Content-Type':'application/json',Cookie:cookie},body:'{}' });
    assert.equal(crossOrigin.status,403);
    const replyBody = { path: '/trophy/20544002', content: '模拟中文评论 & +' };
    assert.equal((await request('reply', replyBody)).status, 401);
    const csrfReply = await fetch(`${base}/api/auth/reply`, { method: 'POST', headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json', Cookie: cookie }, body: JSON.stringify(replyBody) });
    assert.equal(csrfReply.status, 403);
    assert.equal((await request('reply', { ...replyBody, path: '/set/comment/ajax' }, cookie)).status, 400);
    assert.equal((await request('reply', replyBody, cookie)).status, 200);
    assert.match(await (await routedFetch('https://www.psnine.com/trophy/20544002', { headers: { Cookie: 'psnine_test=valid' } })).text(), /模拟中文评论 & \+/);
    assert.equal((await request('reply', { ...replyBody, content: '模拟楼中楼', parentId: '123' }, cookie)).status, 200);
    assert.match(await (await routedFetch('https://www.psnine.com/get/comson?id=123')).text(), /模拟楼中楼/);
    const rejected = await request('reply', { ...replyBody, content: 'DENY' }, cookie);
    assert.equal(rejected.status, 400);
    assert.match((await rejected.json()).message, /手机号/);
    const lost = await request('reply', { ...replyBody, content: 'LOST' }, cookie);
    assert.equal(lost.status, 502);
    assert.match((await lost.json()).message, /先刷新/);
    const afterLoss = await (await routedFetch('https://www.psnine.com/trophy/20544002')).text();
    assert.equal((afterLoss.match(/>LOST</g) || []).length, 1, 'ambiguous commit never automatically retried');
    assert.equal((await request('logout', {}, cookie)).status, 200);
    assert.equal((await (await request('session', null, cookie)).json()).user, null);
    const fs = require('node:fs');
    const vm = require('node:vm');
    const ts = require('typescript');
    const stored = new Map();
    const secureStore = {
      WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'test-accessibility',
      async getItemAsync(key) { return stored.get(key) || null; },
      async setItemAsync(key, value) { stored.set(key, value); },
      async deleteItemAsync(key) { stored.delete(key); },
    };
    const compile = (file, imports) => {
      const ctx = { exports: {}, require: name => imports[name], fetch: routedFetch, URL, URLSearchParams, AbortController, setTimeout, clearTimeout };
      vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText, ctx);
      return ctx.exports;
    };
    const native = () => compile('lib/auth/nativeSession.ts', {
      'expo-secure-store': secureStore,
      './cookies.cjs': require('../lib/auth/cookies.cjs'),
    });
    const client = transport => compile('lib/auth/client.ts', {
      'react-native': { Platform: { OS: 'android' } },
      './nativeSession': transport,
      './protocol.cjs': require('../lib/auth/protocol.cjs'),
    });
    const nativeClient = client(native());
    assert.equal((await nativeClient.signIn('test-player', 'TEST-ONLY-PASSWORD')).username, 'test-player');
    assert.equal(stored.size, 1);
    assert.ok(![...stored.values()][0].includes('TEST-ONLY-PASSWORD'));
    const restartedClient = client(native());
    assert.equal((await restartedClient.getSession()).username, 'test-player', 'reload restores saved cookies');
    const replies = compile('lib/discussion/client.ts', {
      'react-native': { Platform: { OS: 'android' } },
      '../auth/nativeSession': native(),
      './protocol.cjs': require('../lib/discussion/protocol.cjs'),
    });
    await replies.postReply({ path: '/trophy/20544002', content: 'native模拟评论' });
    await replies.postReply({ path: '/trophy/20544002', content: 'native模拟回复', parentId: '123' });
    assert.match(await (await routedFetch('https://www.psnine.com/get/comson?id=123')).text(), /native模拟回复/);
    await restartedClient.signOut();
    assert.equal(stored.size, 0);
    assert.equal(await restartedClient.getSession(), null);
    console.log('PASS: real HTTP Web/native comments, nested replies, CSRF, denied reply, lost response without retries; login, rejection, migration, outage, restore, isolation, CSRF rejection and logout against Postman simulation (SecureStore adapter simulated)');
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
})().catch(error => { console.error(error); process.exitCode = 1; });
