const { test } = require('node:test');
const assert = require('node:assert/strict');
const { submitReply, validPath } = require('../lib/discussion/protocol.cjs');
const page = `<header><button class="auth-user">Test</button></header>
<ul class="list"><li><a onclick="getcomson(this,'123');">评论</a><form class="comson"><textarea name="content"></textarea><input name="id" value="123"></form></li></ul>
<form><input type="hidden" name="type" value="trophy"><input type="hidden" name="param" value="20544002"><input type="hidden" name="token" value="fake-test-token"><textarea name="content"></textarea><button onclick="setcomment(this)">评论</button></form>`;

test('reply reads current form fields and posts encoded text exactly once', async () => {
  const calls = [];
  await submitReply({ path: '/trophy/20544002', content: '中文 & +\n回复' }, async (path, options) => {
    calls.push({ path, options });
    return new Response(options ? '<li><div class="content">中文</div></li>' : page);
  });
  assert.equal(calls.length, 2);
  assert.equal(calls[1].path, '/set/comment/ajax');
  const fields = new URLSearchParams(calls[1].options.body);
  assert.equal(fields.get('content'), '中文 & +\n回复');
  assert.equal(fields.get('token'), 'fake-test-token');
  assert.equal(calls[1].options.headers.Referer, 'https://www.psnine.com/trophy/20544002');
});

test('nested replies require a replyable parent on the current page', async () => {
  let post;
  await submitReply({ path: '/trophy/20544002', content: '回复', parentId: '123' }, async (path, options) => {
    if (options) post = { path, body: new URLSearchParams(options.body) };
    return new Response(options ? '' : page);
  });
  assert.equal(post.path, '/set/comson/ajax');
  assert.equal(post.body.get('id'), '123');
  await assert.rejects(submitReply({ path: '/trophy/20544002', content: '回复', parentId: '999' }, async () => new Response(page)), /无法回复/);
});

test('invalid targets, signed out and closed threads never cause writes', async () => {
  for (const path of ['https://evil.example', '//evil.example', '/set/comment/ajax', '/topic/1?x=2', '/trophy/1/../2']) assert.equal(validPath(path), false);
  for (const content of ['', ' ', 'x'.repeat(10001)]) await assert.rejects(submitReply({ path: '/trophy/1', content }, () => { throw new Error('must not call'); }), /有效/);
  for (const html of ['<header><a href="/auth/user/login">登录</a></header>', '<div>回复不能</div>']) {
    let calls = 0;
    await assert.rejects(submitReply({ path: '/topic/1', content: 'test' }, async () => { calls++; return new Response(html); }));
    assert.equal(calls, 1);
  }
});

test('upstream rejection is shown and ambiguous network outcomes are never retried', async () => {
  await assert.rejects(submitReply({ path: '/trophy/1', content: 'test' }, async (_, options) => options ? new Response('请先绑定手机号', { status: 403 }) : new Response(page)), /请先绑定手机号/);
  for (const response of ['<html>login</html>', 'unexpected']) await assert.rejects(submitReply({ path: '/trophy/1', content: 'test' }, async (_, options) => new Response(options ? response : page)), /未能确认/);
  let writes = 0;
  await assert.rejects(submitReply({ path: '/trophy/1', content: 'test' }, async (_, options) => { if (options) { writes++; throw new Error('response lost after commit'); } return new Response(page); }));
  assert.equal(writes, 1);
});

test('trophy metadata separates reply actions and uses the real parent comment id', () => {
  const fs = require('node:fs');
  const vm = require('node:vm');
  const ts = require('typescript');
  const cheerio = require('cheerio');
  const ctx = { exports: {}, require: name => name.includes('protocol') ? require('../lib/discussion/protocol.cjs') : { absoluteUrl: path => path } };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/parsers/trophyDetail.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, ctx);
  const data = ctx.exports.parseTrophyDetail(cheerio.load(`<div class="box"><h1>新人</h1></div><ul class="list"><li><div class="meta"><a class="psnnode">hozinfei</a></div><div class="content">攻略<br>第二行</div><div class="meta"><span class="r"><a>顶</a><a onclick="getcomson(this,'2689211');">评论</a></span><span>2022-02-11 10:05</span> 北京</div></li></ul>`), '20544002');
  assert.equal(data.tips[0].content, '攻略\n第二行');
  assert.equal(data.tips[0].commentId, '2689211');
  assert.equal(data.tips[0].timestamp, '2022-02-11 10:05');
  assert.equal(data.tips[0].location, '北京');
});
