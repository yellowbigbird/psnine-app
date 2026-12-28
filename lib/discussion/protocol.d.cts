export interface ReplyInput { path: string; content: string; parentId?: string }
export class ReplyError extends Error { constructor(message: string, status?: number); status: number }
export function validPath(path: unknown): boolean;
export function commentId(action?: string): string | undefined;
export function submitReply(body: ReplyInput, request: (path: string, options?: RequestInit) => Promise<Response>): Promise<void>;
