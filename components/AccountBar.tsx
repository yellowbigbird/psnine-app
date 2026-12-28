import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../hooks/useAuth';
import { useSettings } from '../hooks/useSettings';

export function AccountButton() {
  const { user, loading } = useAuth();
  const { colors } = useSettings();
  const router = useRouter();
  return <TouchableOpacity accessibilityRole="button" disabled={loading} onPress={() => router.push(user ? '/profile' : '/login')} style={{ padding: 12 }}>
    <Text numberOfLines={1} style={{ color: colors.primary, fontWeight: '600', maxWidth: 140 }}>{loading ? '检查中…' : user ? user.displayName : '登录'}</Text>
  </TouchableOpacity>;
}

export function AccountBar() {
  const { user, loading, busy, error, refresh, logout } = useAuth();
  const { colors } = useSettings();
  const router = useRouter();
  const [failure, setFailure] = React.useState('');
  const exit = async () => {
    setFailure('');
    try { await logout(); } catch (err) { setFailure(err instanceof Error ? err.message : '退出失败，请重试'); }
  };
  return <View style={{ padding: 16, margin: 16, borderRadius: 12, backgroundColor: colors.surface, gap: 12 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.text, fontWeight: '600' }}>{loading ? '正在检查登录状态…' : user ? `已登录：${user.displayName}` : '尚未登录'}</Text>
        {!user && !loading && <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 6 }}>当前展示所设置 PSN ID 的公开资料</Text>}
      </View>
      <TouchableOpacity accessibilityRole="button" disabled={loading || busy} onPress={() => user ? void exit() : router.push('/login')} style={{ padding: 10 }}>
        <Text style={{ color: colors.primary }}>{busy ? '处理中…' : user ? '退出登录' : '登录'}</Text>
      </TouchableOpacity>
    </View>
    {!!(failure || error) && <View><Text style={{ color: colors.accent }}>{failure || error}</Text><TouchableOpacity onPress={() => void refresh()} style={{ paddingVertical: 8 }}><Text style={{ color: colors.primary }}>重新检查</Text></TouchableOpacity></View>}
  </View>;
}
