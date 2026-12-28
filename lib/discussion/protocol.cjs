const cheerio = require('cheerio');
const ROOT = 'https://www.psnine.com';
class ReplyError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
function validPath(path) { return typeof path === 'string' && /^\/(?:trophy|topic)\/\d+$/.test(path); }
function commentId(action = '') {
  return action.match(/getcomson\(\s*this\s*,\s*['"](\d+)['"]\s*\)/)?.[1];
}
// Read the current page's fields instead of guessing type/param or reusing stale tokens.
async function submitReply(body, request) {
  if (!validPath(body?.path) || typeof body.content !== 'string' || !body.content.trim() || body.content.length > 10000 || (body.parentId !== undefined && (typeof body.parentId !== 'string' || !/^\d+$/.test(body.parentId)))) throw new ReplyError('请输入有效的回复内容（最多 10000 字）');
  const page = await request(body.path);
  if (!page.ok) throw new ReplyError('无法读取当前讨论，请刷新后重试', 502);
  const $ = cheerio.load(await page.text());
  if ($('header a[href*="/auth/user/login"]').length) throw new ReplyError('登录已失效，请重新登录', 401);
  let fields;
  if (body.parentId) {
    const row = $('ul.list > li').filter((_, el) => commentId($(el).find('a[onclick*="getcomson"]').first().attr('onclick')) === body.parentId).first();
    if (!row.length || !row.find('form.comson').length) throw new ReplyError('这条评论目前无法回复，请刷新页面');
    fields = { id: body.parentId, content: body.content.trim() };
  } else {
    const form = $('form').filter((_, el) => $(el).find('[onclick*="setcomment"]').length > 0).first();
    if (!form.length) throw new ReplyError('当前帖子已关闭回复，或账号暂时没有评论权限', 403);
    fields = {};
    form.find('input[type="hidden"][name]').each((_, el) => { fields[$(el).attr('name')] = $(el).attr('value') || ''; });
    if (!fields.type || !fields.param) throw new ReplyError('评论表单发生变化，请前往官网查看', 502);
    fields.content = body.content.trim();
  }
  const response = await request(body.parentId ? '/set/comson/ajax' : '/set/comment/ajax', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: ROOT, Referer: ROOT + body.path, 'X-Requested-With': 'XMLHttpRequest' },
    body: new URLSearchParams(fields).toString(),
  });
  const text = await response.text();
  if (!response.ok) {
    const message = cheerio.load(text).text().trim();
    throw new ReplyError(message && message.length < 400 ? message : `评论提交失败（${response.status}）`, response.status === 401 ? 401 : 400);
  }
  // The website inserts top-level response HTML; full pages/login redirects are not success.
  if (/<!doctype|<html|<header|\/auth\/user\/login/i.test(text) || (!body.parentId && !cheerio.load(text)('.content').length)) throw new ReplyError('未能确认发布结果，请先刷新评论再决定是否重试', 502);
}
module.exports = { ReplyError, validPath, commentId, submitReply };
