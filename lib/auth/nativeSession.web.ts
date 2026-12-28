import type { SessionCookie } from './cookies.cjs';
export async function loadNativeJar(): Promise<SessionCookie[]> { return []; }
export async function saveNativeJar(_value: SessionCookie[]): Promise<void> {}
export async function nativeRequest(_path: string, _options?: RequestInit, _jar?: SessionCookie[]): Promise<Response> {
  throw new Error('Native session transport is unavailable in a browser');
}
