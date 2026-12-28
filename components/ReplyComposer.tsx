import React, { useRef, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../hooks/useAuth';
import { useSettings } from '../hooks/useSettings';
import { postReply } from '../lib/discussion/client';
import { ReplyError } from '../lib/discussion/protocol.cjs';

export function ReplyComposer({ path, parentId, onPosted, trophy = false }: { path: string; parentId?: string; onPosted: () => Promise<unknown>; trophy?: boolean }) {
  const { user, loading, refresh } = useAuth();
  const { colors } = useSettings();
  const router = useRouter();
  const [content, setContent] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const pending = useRef(false);
  const submit = async () => {
    if (pending.current || !content.trim()) return;
    pending.current = true; setBusy(true); setMessage('');
    try {
      await postReply({ path, content, ...(parentId ? { parentId } : {}) });
      setContent(''); setMessage('已发布');
      try { await onPosted(); } catch { setMessage('已发布，评论列表刷新失败，请手动刷新查看'); }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '回复提交失败，输入内容已保留');
      if (error instanceof ReplyError && error.status === 401) void refresh();
    } finally { pending.current = false; setBusy(false); }
  };
  return <View style={{ padding: 16, margin: 12, borderRadius: 12, backgroundColor: colors.surface }}>
    <Text style={{ color: colors.text, fontWeight: '700', marginBottom: 10 }}>{parentId ? '回复这条评论' : trophy ? '发表奖杯心得' : '发表回复'}</Text>
    {trophy && !parentId && <Text style={{ color: colors.textSecondary, lineHeight: 20, marginBottom: 12 }}>请仅发布奖杯攻略相关内容；联机、游戏评价和无关提问请使用官网对应板块。</Text>}
    {user ? <>
      <Text style={{ color: colors.textSecondary, marginBottom: 8 }}>以 {user.displayName} 发布</Text>
      <TextInput accessibilityLabel={parentId ? '回复内容' : '评论内容'} multiline value={content} onChangeText={setContent} editable={!busy} maxLength={10000} placeholder="输入内容…" placeholderTextColor={colors.textSecondary} textAlignVertical="top" style={{ minHeight: 100, color: colors.text, backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: 8, padding: 12, fontSize: 15 }} />
      <TouchableOpacity accessibilityRole="button" disabled={busy || !content.trim()} onPress={() => void submit()} style={{ padding: 14, borderRadius: 8, backgroundColor: colors.primary, marginTop: 12, opacity: busy || !content.trim() ? 0.5 : 1 }}>
        <Text style={{ color: '#fff', textAlign: 'center', fontWeight: '700' }}>{busy ? '发布中…' : '发布评论'}</Text>
      </TouchableOpacity>
    </> : <TouchableOpacity accessibilityRole="button" disabled={loading} onPress={() => router.push({ pathname: '/login', params: { returnTo: path } })} style={{ paddingVertical: 12 }}><Text style={{ color: colors.primary }}>{loading ? '正在检查登录状态…' : '登录后回复 ›'}</Text></TouchableOpacity>}
    {!!message && <Text accessibilityRole="alert" style={{ color: colors.text, marginTop: 12, lineHeight: 22 }}>{message}</Text>}
  </View>;
}
