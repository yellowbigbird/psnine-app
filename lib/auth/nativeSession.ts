import * as SecureStore from 'expo-secure-store';
import { cookieHeader, mergeCookies, type SessionCookie } from './cookies.cjs';
const ROOT = 'https://www.psnine.com';
const KEY = 'psnine.session.v1';
let jar: SessionCookie[] = [];
let restored: Promise<void> | undefined;
let writing = Promise.resolve();
let generation = 0;
export async function loadNativeJar() {
  if (!restored) restored = (async () => {
    const raw = await SecureStore.getItemAsync(KEY);
    if (raw) {
      try {
        const value = JSON.parse(raw);
        if (Array.isArray(value)) jar = value.filter(c => c && ['name','value','domain','path'].every(key => typeof c[key] === 'string'));
      } catch { await SecureStore.deleteItemAsync(KEY); }
    }
  })();
  await restored;
  return jar;
}
export async function saveNativeJar(value: SessionCookie[], replace = true) {
  if (replace) generation++;
  jar = [...value];
  const hasCookies = jar.length > 0;
  const serialized = JSON.stringify(jar);
  writing = writing.catch(() => {}).then(() => hasCookies
    ? SecureStore.setItemAsync(KEY, serialized, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY })
    : SecureStore.deleteItemAsync(KEY));
  await writing;
}
export async function nativeRequest(path: string, options: RequestInit = {}, workingJar?: SessionCookie[]) {
  const active = workingJar || await loadNativeJar();
  const version = generation;
  const url = ROOT + path;
  const response = await fetch(url, {
    ...options,
    credentials: 'omit',
    headers: { 'User-Agent': 'Mozilla/5.0', ...options.headers, Cookie: cookieHeader(active, url) },
  });
  const header = response.headers.get('set-cookie');
  if (header && (workingJar || version === generation)) {
    const updated = mergeCookies(workingJar || jar, header, url);
    if (workingJar) workingJar.splice(0, workingJar.length, ...updated);
    else await saveNativeJar(updated, false);
  }
  return response;
}
