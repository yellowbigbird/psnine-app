const UPSTREAM = 'https://www.psnine.com';
const PROXY_PATH = '/api/psnine';

// Reads only the app's allowed pages on a fixed upstream. Authenticated requests
// use the server-owned cookie jar, never arbitrary browser cookies.
function resolvePage(path) {
  if (!path || !path.startsWith('/') || path.startsWith('//') || /[\\\r\n]/.test(path)) return null;
  const url = new URL(path, UPSTREAM);
  if (url.origin !== UPSTREAM || url.hash) return null;
  if (!/^(?:\/|\/psnid\/[^/]+(?:\/(?:psngame|comment))?|\/psngame\/\d+|\/(?:trophy|topic)\/\d+|\/get\/comson)$/.test(url.pathname)) return null;
  if (url.pathname === '/get/comson' && !/^\d+$/.test(url.searchParams.get('id') || '')) return null;
  return url;
}

function createPsnineProxy({ fetchImpl = fetch, timeoutMs = 15000, cookieFor = () => '', capture = () => {} } = {}) {
  return async (req, res, next) => {
    const request = new URL(req.url, 'http://localhost');
    if (request.pathname !== PROXY_PATH) return next();
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader('X-Content-Type-Options', 'nosniff');

    const fail = (status, message) => {
      res.statusCode = status;
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.end(message);
    };
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      return fail(405, '仅支持读取公开页面');
    }
    const target = resolvePage(request.searchParams.get('path'));
    if (!target) return fail(400, '无效的 PSNine 页面地址');

    try {
      const response = await fetchImpl(target.href, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1',
          Accept: 'text/html,application/xhtml+xml',
          'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
          ...(cookieFor(req, target.href) ? { Cookie: cookieFor(req, target.href) } : {}),
        },
        redirect: 'manual',
        signal: AbortSignal.timeout(timeoutMs),
      });
      capture(req, response, target.href);
      if (!response.ok) return fail(502, `PSNine 页面请求失败（${response.status}）`);
      if (!(response.headers.get('content-type') || '').includes('text/html')) {
        return fail(502, 'PSNine 返回了无法识别的页面');
      }
      const html = await response.text();
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end(html);
    } catch (error) {
      const timedOut = error.name === 'TimeoutError' || error.name === 'AbortError';
      return fail(timedOut ? 504 : 502, timedOut ? 'PSNine 请求超时，请重试' : '暂时无法连接 PSNine，请稍后重试');
    }
  };
}

module.exports = { createPsnineProxy, resolvePage };
