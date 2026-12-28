const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const cheerio = require('cheerio');
const source = ts.transpileModule(fs.readFileSync(require.resolve('../lib/parsers/home.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText;
const context = { exports: {}, URL };
vm.runInNewContext(source, context);
const { parseHome } = context.exports;
const fixture = `
<div class="hot-wall"><a class="hot-item" href="/game/42"><img src="//cdn.example.com/cover.png"><span class="name">游戏 &amp; DLC</span><span class="heat">🔥 89 玩家</span></a></div>
<div class="channels"><a class="ch-card" href="/node/news"><div class="name">新闻</div><div class="desc">资讯</div></a><a class="ch-sub" href="/node/talk">闲谈</a></div>
<div class="topic-row"><img class="avatar" src="/avatar.png"><span class="tag">攻略</span><div class="topic-main"><span class="title"><a href="/topic/12">通关心得</a></span><span class="desc">通关心得</span></div><span class="meta"><span class="author"><a href="/psnid/player">玩家</a></span><span>今天 07:42</span><span class="replies"><a href="/topic/12#comment">27</a></span></span></div>
<div class="tip-item"><a href="/trophy/123"><img class="cover" src="/trophy.png"></a><div class="body"><div class="text"><a href="/trophy/123">技巧一</a></div><div class="meta"><span class="trophy-ico"></span><span><a href="/psnid/player">玩家</a></span><span>25分钟前</span><span class="game">「游戏」</span></div></div></div>
<div class="tip-item"><div class="body"><div class="text"><a href="/trophy/123">技巧二</a></div><div class="meta"><span>26分钟前</span></div></div></div>
<div class="review-item"><div class="body"><div class="text"><a href="/psngame/42/comment">不错</a></div><div class="meta"><span class="stars"><span>★</span><span class="score">3.0</span></span><span><a href="/psnid/player">玩家</a></span><span>3小时前</span><span class="game">「游戏」</span></div></div></div>`;

test('parses all homepage sections, metadata and canonical destinations', () => {
  const home = parseHome(cheerio.load(fixture));
  assert.equal(home.games[0].title, '游戏 & DLC');
  assert.equal(home.games[0].url, 'https://www.psnine.com/game/42');
  assert.equal(home.games[0].image, 'https://cdn.example.com/cover.png');
  assert.equal(home.games[0].heat, '🔥 89 玩家');
  assert.equal(home.channels[0].title, '新闻');
  assert.equal(home.channels[1].title, '闲谈');
  assert.equal(home.topics.length, 1);
  assert.equal(home.topics[0].authorUrl, 'https://www.psnine.com/psnid/player');
  assert.equal(home.topics[0].timestamp, '今天 07:42');
  assert.equal(home.topics[0].replies, '27');
  assert.equal(home.topics[0].category, '攻略');
  assert.equal(home.tips.length, 2, 'multiple tips for the same trophy must remain separate');
  assert.equal(home.tips[0].timestamp, '25分钟前');
  assert.equal(home.tips[1].image, '', 'missing images should not point to the homepage');
  assert.equal(home.reviews[0].score, '3.0');
  assert.equal(home.reviews[0].timestamp, '3小时前');
  assert.equal(home.reviews[0].url, 'https://www.psnine.com/psngame/42/comment');
});

test('allows partial sections but rejects empty, login and challenge pages', () => {
  assert.equal(parseHome(cheerio.load('<div class="hot-wall"><a class="hot-item" href="/game/1"><span class="name">游戏</span></a></div>')).topics.length, 0);
  assert.throws(() => parseHome(cheerio.load('<form>登录</form>')), /暂时无法读取/);
});

test('ignores empty and non-web destinations', () => {
  const home = parseHome(cheerio.load(fixture + '<div class="hot-wall"><a class="hot-item" href="javascript:alert(1)"><span class="name">忽略</span></a><a class="hot-item"><span class="name">无链接</span></a></div>'));
  assert.equal(home.games.length, 1);
});
