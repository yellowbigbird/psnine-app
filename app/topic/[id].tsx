import React, { useState } from 'react';
import { View, Text, ScrollView, Image, Linking, TouchableOpacity, RefreshControl } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fetchPage } from '../../lib/scraper';
import { parseTopic } from '../../lib/parsers/topic';
import { useSettings } from '../../hooks/useSettings';
import { Loading, ErrorView } from '../../components/Loading';
import { ReplyComposer } from '../../components/ReplyComposer';

export default function TopicScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useSettings();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [page, setPage] = useState(1);
  const path = `/topic/${id}`;
  const { data, error, isLoading, isRefetching, refetch } = useQuery({ queryKey: ['topic', id, page], queryFn: async () => parseTopic(await fetchPage(`${path}?page=${page}`)), enabled: /^\d+$/.test(id || '') });
  if (isLoading) return <Loading text="加载帖子…" />;
  if (!data) return <ErrorView message={error?.message || '帖子加载失败'} onRetry={refetch} />;
  return <ScrollView keyboardShouldPersistTaps="handled" style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: 16, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24 }} refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />}>
    <TouchableOpacity onPress={() => router.canGoBack() ? router.back() : router.replace('/')} style={{ paddingVertical: 12 }}><Text style={{ color: colors.primary }}>‹ 返回</Text></TouchableOpacity>
    <View style={{ padding: 16, backgroundColor: colors.surface, borderRadius: 12 }}>
      <Text style={{ color: colors.text, fontSize: 22, fontWeight: '700' }}>{data.title}</Text>
      <Text style={{ color: colors.textSecondary, marginVertical: 12 }}>{data.author}</Text>
      <Text selectable style={{ color: colors.text, fontSize: 15, lineHeight: 25 }}>{data.content}</Text>
      {data.images.map((uri, i) => <Image key={i} source={{ uri }} resizeMode="contain" style={{ width: '100%', height: 300, marginTop: 12 }} />)}
      {data.links.map((link, i) => <TouchableOpacity key={i} onPress={() => void Linking.openURL(link.url)} style={{ paddingVertical: 10 }}><Text style={{ color: colors.primary }}>{link.title || '查看链接'} ↗</Text></TouchableOpacity>)}
    </View>
    <Text style={{ color: colors.text, fontSize: 18, fontWeight: '700', marginVertical: 16 }}>评论</Text>
    {data.comments.map(comment => <View key={comment.id} style={{ padding: 16, marginBottom: 10, borderRadius: 12, backgroundColor: colors.surface }}>
      <Text style={{ color: colors.text, fontWeight: '700' }}>{comment.author}</Text>
      <Text style={{ color: colors.textSecondary, fontSize: 12, marginVertical: 8 }}>{comment.meta}</Text>
      <Text selectable style={{ color: colors.text, lineHeight: 24 }}>{comment.content}</Text>
    </View>)}
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
      {data.pages.map((item, index) => <TouchableOpacity key={index} onPress={() => { const next = new URL(item.href, 'https://www.psnine.com').searchParams.get('page'); if (next && /^\d+$/.test(next)) setPage(Number(next)); }} style={{ padding: 12 }}><Text style={{ color: colors.primary }}>{item.label}</Text></TouchableOpacity>)}
    </View>
    {data.closed ? <Text style={{ color: colors.textSecondary, padding: 16 }}>此帖已关闭回复</Text> : <ReplyComposer key={id} path={path} onPosted={async () => { const result = await refetch(); if (result.error) throw result.error; }} />}
  </ScrollView>;
}
