import { Platform } from 'react-native';
import { checkedIdentity, loginResult, type AuthUser } from './protocol.cjs';
import { nativeRequest, saveNativeJar } from './nativeSession';
import type { SessionCookie } from './cookies.cjs';

export class AuthError extends Error {
  constructor(message: string, public code?: string) { super(message); }
}
async function timed<T>(run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try { return await run(controller.signal); }
  catch (error) { if (controller.signal.aborted) throw new Error('请求超时，请重试'); throw error; }
  finally { clearTimeout(timeout); }
}
async function web(action: string, signal: AbortSignal, body?: object): Promise<AuthUser | null> {
  const response = await fetch(`/api/auth/${action}`, {
    method: body ? 'POST' : 'GET', credentials: 'same-origin', signal,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await response.text();
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('登录服务不可用，请重启 npm 开发服务后重试'); }
  if (!response.ok) throw new AuthError(data.message || '请求失败，请重试', data.code);
  return data.user;
}
export async function getSession(): Promise<AuthUser | null> {
  return timed(async signal => {
    if (Platform.OS === 'web') return web('session', signal);
    const response = await nativeRequest('/', { signal });
    if (!response.ok) throw new Error('暂时无法检查登录状态');
    const user = checkedIdentity(await response.text());
    if (!user) await saveNativeJar([]);
    return user;
  });
}
export async function signIn(username: string, password: string): Promise<AuthUser> {
  return timed(async signal => {
    if (Platform.OS === 'web') {
      const user = await web('login', signal, { username, password });
      if (!user) throw new Error('未能确认登录状态');
      return user;
    }
    const jar: SessionCookie[] = [];
    const init = await nativeRequest('/auth/user/login', { signal }, jar);
    if (!init.ok) throw new Error('无法连接登录服务');
    await init.text();
    const response = await nativeRequest('/auth/user/checkUserInfo', {
      method: 'POST', signal,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: 'https://www.psnine.com', Referer: 'https://www.psnine.com/auth/user/login' },
      body: new URLSearchParams({ username: username.trim(), pass: password }).toString(),
    }, jar);
    if (!response.ok) throw new Error('登录服务暂时不可用');
    const result = loginResult(await response.text());
    if (!result.ok) throw new AuthError(result.message || '登录失败', result.code);
    const check = await nativeRequest('/', { signal }, jar);
    if (!check.ok) throw new Error('未能确认登录状态，请重试');
    const user = checkedIdentity(await check.text());
    if (!user) throw new Error('未能保存登录会话，请重试');
    await saveNativeJar(jar);
    return user;
  });
}
export async function signOut(): Promise<void> {
  await timed(async signal => {
    if (Platform.OS === 'web') { await web('logout', signal, {}); return; }
    try { await nativeRequest('/sign/out', { signal }); } catch { /* Revoke the local session even when offline. */ }
    await saveNativeJar([]);
  });
}
