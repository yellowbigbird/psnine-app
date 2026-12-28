import { Platform } from 'react-native';
import { nativeRequest } from '../auth/nativeSession';
import { submitReply, ReplyError, type ReplyInput } from './protocol.cjs';

export async function postReply(body: ReplyInput): Promise<void> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    if (Platform.OS !== 'web') {
      await submitReply(body, (path, options) => nativeRequest(path, { ...options, signal: controller.signal }));
      return;
    }
    const response = await fetch('/api/auth/reply', {
      method: 'POST', credentials: 'same-origin', signal: controller.signal,
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    const data = await response.json();
    if (!response.ok) throw new ReplyError(data.message || '回复提交失败', response.status);
  } catch (error) {
    if (error instanceof ReplyError) throw error;
    throw new Error('网络异常，未能确认发布结果。请先刷新评论再决定是否重试，输入内容已保留。');
  } finally { clearTimeout(timer); }
}
