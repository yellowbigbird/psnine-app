import React from 'react';
import {
  Alert, Image, Linking, RefreshControl, ScrollView, StyleSheet,
  Text, TouchableOpacity, View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useHome } from '../../hooks/useHome';
import { useSettings } from '../../hooks/useSettings';
import { Loading, ErrorView } from '../../components/Loading';
import type { HomePost } from '../../lib/parsers/home';

export default function HomeScreen() {
  const { colors } = useSettings();
  const router = useRouter();
  const { data, isLoading, error, refetch, isRefetching } = useHome();

  const open = async (url: string) => {
    const path = new URL(url).pathname;
    const topic = path.match(/^\/topic\/(\d+)$/);
    const trophy = path.match(/^\/trophy\/(\d+)$/);
    const profile = path.match(/^\/psnid\/([^/]+)$/);
    if (trophy) {
      router.push({ pathname: '/trophy/[id]', params: { id: trophy[1] } });
    } else if (topic) {
      router.push({ pathname: '/topic/[id]', params: { id: topic[1] } });
    } else if (profile) {
      router.push({ pathname: '/profile/[username]', params: { username: decodeURIComponent(profile[1]) } });
    } else {
      try {
        await Linking.openURL(url);
      } catch {
        Alert.alert('无法打开页面', '请稍后重试');
      }
    }
  };

  if (isLoading) return <Loading text="加载首页中..." />;
  if (!data) return <ErrorView message={error?.message || '首页加载失败'} onRetry={refetch} />;

  const heading = (title: string, subtitle: string, path: string) => (
    <View style={styles.sectionHeader}>
      <View style={styles.flex}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>{title}</Text>
        {!!subtitle && <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{subtitle}</Text>}
      </View>
      <TouchableOpacity accessibilityRole="link" accessibilityLabel={`查看更多${title}`} onPress={() => open(`https://www.psnine.com${path}`)} style={styles.more}>
        <Text style={{ color: colors.primary }}>更多 ›</Text>
      </TouchableOpacity>
    </View>
  );

  const postList = (posts: HomePost[]) => posts.length ? posts.map((post, index) => (
    <View key={`${post.url}-${index}`} style={[styles.post, { borderTopColor: colors.border }]}>
      <TouchableOpacity accessibilityRole="link" onPress={() => open(post.url)} style={styles.postMain}>
        <View style={[styles.thumbnail, { backgroundColor: colors.card }]}>
          {post.image ? <Image source={{ uri: post.image }} style={styles.thumbnail} /> : <Ionicons name="chatbubble-outline" color={colors.textSecondary} size={22} />}
        </View>
        <View style={styles.flex}>
          {!!post.category && <Text style={[styles.category, { color: colors.primary }]}>{post.category}</Text>}
          <Text style={[styles.postTitle, { color: colors.text }]} numberOfLines={3}>{post.title}</Text>
          {!!post.game && <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{post.game}</Text>}
          {!!post.score && <Text style={[styles.subtitle, { color: colors.gold }]}>★ {post.score} / 5</Text>}
        </View>
        <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
      </TouchableOpacity>
      <View style={styles.meta}>
        {!!post.author && (
          <TouchableOpacity accessibilityRole="link" disabled={!post.authorUrl} onPress={() => open(post.authorUrl)}>
            <Text style={[styles.metaText, { color: colors.primary }]}>{post.author}</Text>
          </TouchableOpacity>
        )}
        <Text style={[styles.metaText, { color: colors.textSecondary }]}>{post.timestamp}</Text>
        {!!post.replies && <Text style={[styles.metaText, { color: colors.textSecondary }]}>回复 {post.replies}</Text>}
      </View>
    </View>
  )) : <Text style={[styles.empty, { color: colors.textSecondary }]}>暂无内容</Text>;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={colors.primary} />}
    >
      <View style={styles.brandRow}>
        <View>
          <Text style={[styles.brand, { color: colors.text }]}>PSNINE</Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>发现游戏 · 分享白金心得</Text>
        </View>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="搜索 PSN 用户" onPress={() => router.push('/search')} style={[styles.search, { backgroundColor: colors.surface }]}>
          <Ionicons name="search" size={21} color={colors.primary} />
        </TouchableOpacity>
      </View>
      {!!error && <View style={[styles.notice, { backgroundColor: colors.surface }]}>
        <Text style={{ color: colors.accent }}>刷新失败，正在显示上次加载的内容</Text>
        <TouchableOpacity onPress={() => refetch()}><Text style={{ color: colors.primary }}>重试</Text></TouchableOpacity>
      </View>}
      <View style={[styles.section, { backgroundColor: colors.surface }]}>
        {heading('热门游戏', '近 3 天活跃度 TOP10', '/psngame')}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.gameList}>
          {data.games.map(game => (
            <TouchableOpacity accessibilityRole="link" key={game.url} onPress={() => open(game.url)} style={styles.game}>
              <View style={[styles.cover, { backgroundColor: colors.card }]}>
                {!!game.image && <Image source={{ uri: game.image }} style={styles.cover} />}
              </View>
              <Text style={[styles.gameTitle, { color: colors.text }]} numberOfLines={2}>{game.title}</Text>
              <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{game.heat}</Text>
            </TouchableOpacity>
          ))}
          {!data.games.length && <Text style={{ color: colors.textSecondary }}>暂无热门游戏</Text>}
        </ScrollView>
      </View>
      <View style={[styles.section, styles.channels, { backgroundColor: colors.surface }]}>
        <Text style={[styles.sectionTitle, { color: colors.text, width: '100%' }]}>分区频道</Text>
        {data.channels.map(channel => (
          <TouchableOpacity accessibilityRole="link" key={channel.url} onPress={() => open(channel.url)} style={[styles.channel, { backgroundColor: colors.card }]}>
            <Text style={{ color: colors.primary, fontWeight: '600' }}>{channel.title}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <View style={[styles.section, { backgroundColor: colors.surface }]}>
        {heading('主题列表', '社区资讯与玩家讨论', '/topic')}
        {postList(data.topics)}
      </View>
      <View style={[styles.section, { backgroundColor: colors.surface }]}>
        {heading('奖杯 Tips', '全站奖杯技巧分享', '/trophy')}
        {postList(data.tips)}
      </View>
      <View style={[styles.section, { backgroundColor: colors.surface }]}>
        {heading('游戏评论', '真实玩家短评', '/psngame/game/commentlist')}
        {postList(data.reviews)}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 16, paddingBottom: 32, maxWidth: 900, width: '100%', alignSelf: 'center' },
  flex: { flex: 1 },
  brandRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8 },
  brand: { fontSize: 28, fontWeight: '800', letterSpacing: 2 },
  search: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  section: { borderRadius: 16, overflow: 'hidden' },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', padding: 16 },
  sectionTitle: { fontSize: 18, fontWeight: '700' },
  subtitle: { fontSize: 12, marginTop: 5, lineHeight: 18 },
  more: { paddingVertical: 12, paddingLeft: 12 },
  gameList: { gap: 12, paddingHorizontal: 16, paddingBottom: 16 },
  game: { width: 120 },
  cover: { width: 120, height: 120, borderRadius: 10 },
  gameTitle: { fontSize: 14, fontWeight: '600', marginTop: 9, minHeight: 40, lineHeight: 20 },
  channels: { padding: 16, flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  channel: { paddingHorizontal: 16, paddingVertical: 13, borderRadius: 10 },
  post: { padding: 16, borderTopWidth: StyleSheet.hairlineWidth },
  postMain: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  thumbnail: { width: 48, height: 48, borderRadius: 8, justifyContent: 'center', alignItems: 'center' },
  category: { fontSize: 11, fontWeight: '700', marginBottom: 4 },
  postTitle: { fontSize: 15, lineHeight: 23, fontWeight: '500' },
  meta: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 10, alignItems: 'center' },
  metaText: { fontSize: 12, paddingVertical: 4 },
  empty: { padding: 16 },
  notice: { padding: 16, borderRadius: 12, gap: 8 },
});
