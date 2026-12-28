const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const cheerio = require('cheerio');
const compiled = ts.transpileModule(fs.readFileSync(require.resolve('../lib/scraper.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText;

function load(platform, fetchImpl) {
  const context = {
    exports: {}, fetch: fetchImpl, AbortController, setTimeout, clearTimeout,
    require: name => name === 'cheerio' ? cheerio : name.includes('nativeSession')
      ? { nativeRequest: (path, options) => fetchImpl('https://www.psnine.com' + path, options) }
      : { Platform: { OS: platform } },
  };
  vm.runInNewContext(compiled, context);
  return context.exports.fetchPage;
}

test('web requests use a same-origin URL and preserve the complete page query', async () => {
  let captured;
  const fetchPage = load('web', async (url, options) => {
    captured = { url, options };
    return new Response('<h1>首页</h1>');
  });
  const path = '/psnid/player/psngame?page=2&title=游戏';
  const $ = await fetchPage(path);
  assert.equal(captured.url, '/api/psnine?path=' + encodeURIComponent(path));
  assert.equal(captured.options.headers['User-Agent'], undefined);
  assert.equal($('h1').text(), '首页');
});

test('native requests continue to go directly to PSNine', async () => {
  let captured;
  const fetchPage = load('android', async (url) => {
    captured = url;
    return new Response('<h1>奖杯</h1>');
  });
  await fetchPage('/trophy/123');
  assert.equal(captured, 'https://www.psnine.com/trophy/123');
});

test('web displays the proxy error message, but never renders an HTML error page', async () => {
  await assert.rejects(load('web', async () => new Response('暂时无法连接 PSNine，请稍后重试', { status: 502 }))('/'), /暂时无法连接 PSNine/);
  await assert.rejects(load('web', async () => new Response('<html>not found</html>', { status: 404 }))('/'), /页面加载失败（404）/);
});
