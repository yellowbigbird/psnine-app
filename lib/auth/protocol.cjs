const cheerio = require('cheerio');
function identity(html) {
  const $ = cheerio.load(html);
  const name = $('header .auth-user .name').first().text().trim();
  const href = $('header .user-menu-list a[href*="/psnid/"]').first().attr('href');
  if (!name || !href) return null;
  const url = new URL(href, 'https://www.psnine.com');
  const match = url.pathname.match(/^\/psnid\/([^/]+)$/);
  if (url.origin !== 'https://www.psnine.com' || !match) return null;
  return { username: decodeURIComponent(match[1]), displayName: name };
}
function loginResult(text) {
  const value = text.trim();
  if (value === '2') return { ok: true };
  let migration = value === '1' || value === '3';
  try { const data = JSON.parse(value); migration ||= data.code === 1 && !!data.ticket; } catch {}
  if (migration) return { ok: false, code: 'MIGRATION_REQUIRED', message: '此账号需要先在官网完成手机号绑定或账号迁移，再返回 App 登录。' };
  return { ok: false, code: 'INVALID_CREDENTIALS', message: value && value.length < 150 && !/[<>]/.test(value) && value !== '0' ? value : '登录失败，请检查用户名和密码' };
}
function checkedIdentity(html) {
  const user = identity(html);
  if (user) return user;
  const $ = cheerio.load(html);
  if ($('header a[href$="/auth/user/login"]').length) return null;
  throw new Error('暂时无法确认官网登录状态，请重试');
}
module.exports = { identity, checkedIdentity, loginResult };
