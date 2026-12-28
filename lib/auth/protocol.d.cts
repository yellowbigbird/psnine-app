export interface AuthUser { username: string; displayName: string }
export function identity(html: string): AuthUser | null;
export function checkedIdentity(html: string): AuthUser | null;
export function loginResult(text: string): { ok: boolean; code?: string; message?: string };
