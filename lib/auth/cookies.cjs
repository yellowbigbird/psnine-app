const { splitCookiesString, parseString } = require('set-cookie-parser');

function mergeCookies(jar, header, source, now = Date.now()) {
  const url = new URL(source);
  let result = jar.filter(c => c.expires == null || c.expires > now);
  for (const raw of splitCookiesString(header || '')) {
    const c = parseString(raw, { decodeValues: false });
    const domain = (c.domain || url.hostname).replace(/^\./, '').toLowerCase();
    if (url.hostname !== domain && !url.hostname.endsWith('.' + domain)) continue;
    const path = c.path?.startsWith('/') ? c.path : url.pathname.slice(0, url.pathname.lastIndexOf('/') + 1) || '/';
    const expires = c.maxAge !== undefined ? now + Number(c.maxAge) * 1000 : c.expires?.getTime();
    result = result.filter(old => !(old.name === c.name && old.domain === domain && old.path === path));
    if (expires == null || expires > now) result.push({ name: c.name, value: c.value, domain, hostOnly: !c.domain, path, secure: !!c.secure, expires });
  }
  return result;
}
function cookieHeader(jar, target, now = Date.now()) {
  const url = new URL(target);
  return jar.filter(c => (c.expires == null || c.expires > now) &&
    (c.hostOnly ? url.hostname === c.domain : url.hostname === c.domain || url.hostname.endsWith('.' + c.domain)) &&
    (url.pathname === c.path || url.pathname.startsWith(c.path.endsWith('/') ? c.path : c.path + '/')) &&
    (!c.secure || url.protocol === 'https:'))
    .sort((a,b) => b.path.length - a.path.length).map(c => `${c.name}=${c.value}`).join('; ');
}
module.exports = { mergeCookies, cookieHeader };
