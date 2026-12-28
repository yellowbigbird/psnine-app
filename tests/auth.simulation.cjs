// Run with: postman simulation run postman/simulations/psnine-auth.sim.yaml --port 4507 --no-history
// Then: node tests/auth.simulation.cjs
const assert = require('node:assert/strict');
const http = require('node:http');
const { createAuth } = require('../server/auth.cjs');
const simulation = process.env.PSNINE_SIMULATION_URL || 'http://127.0.0.1:4507/psnine';
const routedFetch = (url, options) => fetch(simulation + new URL(url).pathname, options);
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
    await restartedClient.signOut();
    assert.equal(stored.size, 0);
    assert.equal(await restartedClient.getSession(), null);
    console.log('PASS: real HTTP Web/native login, rejection, migration, outage, restore, isolation, CSRF rejection and logout against Postman simulation (SecureStore adapter simulated)');
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
})().catch(error => { console.error(error); process.exitCode = 1; });
