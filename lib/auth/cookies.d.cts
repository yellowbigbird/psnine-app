export interface SessionCookie { name: string; value: string; domain: string; hostOnly: boolean; path: string; secure: boolean; expires?: number }
export function mergeCookies(jar: SessionCookie[], header: string, source: string, now?: number): SessionCookie[];
export function cookieHeader(jar: SessionCookie[], target: string, now?: number): string;
