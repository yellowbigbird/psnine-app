import * as cheerio from 'cheerio';
import { Platform } from 'react-native';
import { nativeRequest } from './auth/nativeSession';

const BASE_URL = 'https://www.psnine.com';

export async function fetchPage(path: string): Promise<cheerio.CheerioAPI> {
  // Browsers require a same-origin proxy; native clients can fetch directly.
  const url = Platform.OS === 'web'
    ? `/api/psnine?path=${encodeURIComponent(path)}`
    : `${BASE_URL}${path}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const options: RequestInit = {
      signal: controller.signal,
      headers: {
        ...(Platform.OS !== 'web' ? {
          'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
        } : {}),
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
      },
    };
    const res = Platform.OS === 'web'
      ? await fetch(url, { ...options, credentials: 'same-origin' })
      : await nativeRequest(path, options);
    if (!res.ok) {
      const detail = Platform.OS === 'web' ? await res.text() : '';
      throw new Error(detail && detail.length < 200 && !detail.includes('<')
        ? detail
        : `页面加载失败（${res.status}），请稍后重试`);
    }
    const html = await res.text();
    return cheerio.load(html);
  } catch (error) {
    if (controller.signal.aborted) throw new Error('页面请求超时，请重试');
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export function absoluteUrl(path: string): string {
  if (path.startsWith('http')) return path;
  if (path.startsWith('//')) return `https:${path}`;
  return `${BASE_URL}${path}`;
}
