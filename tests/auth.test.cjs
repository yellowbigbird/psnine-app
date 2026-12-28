const { test } = require('node:test');
const assert = require('node:assert/strict');
const { identity, checkedIdentity, loginResult } = require('../lib/auth/protocol.cjs');
const { mergeCookies, cookieHeader } = require('../lib/auth/cookies.cjs');

test('login requires confirmed identity and preserves migration as a separate outcome', () => {
  assert.equal(identity('<main><a href="/psnid/someone">someone</a></main>'), null);
  assert.equal(identity('<header><button class="auth-user"><span class="name">Player</span></button><nav class="user-menu-list"><a href="/psnid/player">主页</a></nav></header>').username, 'player');
  assert.equal(loginResult('2').ok, true);
  for (const text of ['1','3','{"code":1,"ticket":"test-only"}']) assert.equal(loginResult(text).code, 'MIGRATION_REQUIRED');
  assert.equal(loginResult('<html>error</html>').code, 'INVALID_CREDENTIALS');
  assert.equal(loginResult('用户名或密码错误').message, '用户名或密码错误');
  assert.equal(checkedIdentity('<header><a href="/auth/user/login">登录</a></header>'), null);
  assert.throws(() => checkedIdentity('<html>challenge or broken page</html>'), /无法确认/);
});

test('cookie jar handles combined headers, expiry, replacement and domain/path scope', () => {
  const now = Date.UTC(2026,9,30);
  let jar = mergeCookies([], 'session=one; Path=/; Secure; HttpOnly, remember=two; Expires=Wed, 30 Oct 2030 00:00:00 GMT; Domain=.psnine.com; Path=/', 'https://www.psnine.com/auth/user/login', now);
  assert.equal(cookieHeader(jar, 'https://www.psnine.com/', now), 'session=one; remember=two');
  assert.equal(cookieHeader(jar, 'https://evil.example/', now), '');
  assert.equal(cookieHeader(jar, 'https://psnine.com/', now), 'remember=two');
  assert.equal(cookieHeader(jar, 'http://www.psnine.com/', now), 'remember=two');
  jar = mergeCookies(jar, 'session=new; Path=/; Max-Age=0', 'https://www.psnine.com/', now);
  assert.equal(cookieHeader(jar, 'https://www.psnine.com/', now), 'remember=two');
  jar = mergeCookies(jar, 'scoped=x; Path=/auth; Secure', 'https://www.psnine.com/', now);
  assert.ok(cookieHeader(jar, 'https://www.psnine.com/auth/user/login', now).includes('scoped=x'));
  assert.ok(!cookieHeader(jar, 'https://www.psnine.com/authentic', now).includes('scoped=x'));
  assert.equal(mergeCookies([], 'bad=x; Domain=evil.example; Path=/', 'https://www.psnine.com/', now).length, 0);
  assert.equal(mergeCookies([], 'expired=x; Expires=Thu, 01 Jan 1970 00:00:00 GMT', 'https://www.psnine.com/', now).length, 0);
});
