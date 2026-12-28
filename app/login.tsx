import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, KeyboardAvoidingView, Platform, Linking } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSettings } from '../hooks/useSettings';
import { useAuth } from '../hooks/useAuth';
import { AuthError } from '../lib/auth/client';

export default function LoginScreen() {
  const { colors, psnId } = useSettings();
  const { login, busy, user } = useAuth();
  const router = useRouter();
  const { returnTo } = useLocalSearchParams<{ returnTo?: string }>();
  const insets = useSafeAreaInsets();
  const [username, setUsername] = useState(psnId);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [migration, setMigration] = useState(false);
  const submit = async () => {
    if (busy) return;
    if (!username.trim() || !password) { setError('请输入用户名和密码'); return; }
    setError(''); setMigration(false);
    try {
      await login(username.trim(), password);
      setPassword('');
      const destination = typeof returnTo === 'string' && returnTo.match(/^\/(trophy|topic)\/(\d+)$/);
      if (destination) router.dismissTo({ pathname: destination[1] === 'trophy' ? '/trophy/[id]' : '/topic/[id]', params: { id: destination[2] } });
      else router.replace('/profile');
    } catch (err) {
      setError(err instanceof Error ? err.message : '登录失败，请重试');
      setMigration(err instanceof AuthError && err.code === 'MIGRATION_REQUIRED');
      setPassword('');
    }
  };
  const official = async (path: string) => {
    try { await Linking.openURL('https://www.psnine.com' + path); }
    catch { setError('无法打开官网，请稍后重试'); }
  };
  return <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView contentContainerStyle={{ padding: 24, paddingTop: insets.top + 16, flexGrow: 1 }} keyboardShouldPersistTaps="handled">
      <TouchableOpacity accessibilityRole="button" onPress={() => router.canGoBack() ? router.back() : router.replace('/')} style={{ paddingVertical: 12, alignSelf: 'flex-start' }}>
        <Text style={{ color: colors.primary }}>‹ 返回</Text>
      </TouchableOpacity>
      <View style={[styles.card, { backgroundColor: colors.surface }]}>
        <Text style={[styles.title, { color: colors.text }]}>PSNINE 登录</Text>
        <Text style={[styles.note, { color: colors.textSecondary }]}>使用 PSNine 网站账号登录</Text>
        {!!user && <Text style={[styles.note, { color: colors.textSecondary }]}>当前账号：{user.displayName}</Text>}
        <Text style={[styles.label, { color: colors.text }]}>用户名</Text>
        <TextInput accessibilityLabel="用户名" value={username} onChangeText={setUsername} editable={!busy} autoCapitalize="none" autoCorrect={false} autoComplete="username" textContentType="username" placeholder="PSNine 用户名" placeholderTextColor={colors.textSecondary} style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]} returnKeyType="next" />
        <Text style={[styles.label, { color: colors.text }]}>密码</Text>
        <View style={[styles.passwordRow, { borderColor: colors.border, backgroundColor: colors.card }]}>
          <TextInput accessibilityLabel="密码" value={password} onChangeText={setPassword} editable={!busy} secureTextEntry={!showPassword} autoCapitalize="none" autoCorrect={false} autoComplete="current-password" textContentType="password" placeholder="PSNine 密码" placeholderTextColor={colors.textSecondary} style={[styles.passwordInput, { color: colors.text }]} onSubmitEditing={() => void submit()} returnKeyType="go" />
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={showPassword ? '隐藏密码' : '显示密码'} onPress={() => setShowPassword(!showPassword)} style={{ padding: 12 }}><Text style={{ color: colors.primary }}>{showPassword ? '隐藏' : '显示'}</Text></TouchableOpacity>
        </View>
        {!!error && <Text accessibilityRole="alert" style={{ color: colors.accent, marginTop: 16, lineHeight: 22 }}>{error}</Text>}
        {migration && <TouchableOpacity onPress={() => official('/auth/user/login')} style={{ paddingVertical: 12 }}><Text style={{ color: colors.primary }}>前往官网完成绑定 ›</Text></TouchableOpacity>}
        <TouchableOpacity accessibilityRole="button" disabled={busy} onPress={() => void submit()} style={[styles.submit, { backgroundColor: colors.primary, opacity: busy ? 0.6 : 1 }]}><Text style={{ color: '#fff', fontSize: 16, fontWeight: '700' }}>{busy ? '正在登录…' : '登录'}</Text></TouchableOpacity>
        <View style={styles.links}>
          <TouchableOpacity onPress={() => official('/auth/user/forgot_password')}><Text style={{ color: colors.primary }}>忘记密码</Text></TouchableOpacity>
          <TouchableOpacity onPress={() => official('/auth/user/register')}><Text style={{ color: colors.primary }}>注册账号</Text></TouchableOpacity>
        </View>
        <Text style={[styles.note, { color: colors.textSecondary }]}>登录后会保存会话，不保存密码。官网旧账号如需绑定手机号，请完成绑定后再回来登录。</Text>
      </View>
    </ScrollView>
  </KeyboardAvoidingView>;
}
const styles = StyleSheet.create({
  card: { width: '100%', maxWidth: 440, alignSelf: 'center', borderRadius: 18, padding: 24, marginTop: 24 },
  title: { fontSize: 25, fontWeight: '700' },
  note: { fontSize: 13, lineHeight: 21, marginTop: 12 },
  label: { fontSize: 15, fontWeight: '600', marginTop: 24, marginBottom: 10 },
  input: { borderWidth: 1, borderRadius: 10, padding: 14, fontSize: 16 },
  passwordRow: { borderWidth: 1, borderRadius: 10, flexDirection: 'row', alignItems: 'center' },
  passwordInput: { flex: 1, minWidth: 0, padding: 14, fontSize: 16 },
  submit: { borderRadius: 10, padding: 15, marginTop: 24, alignItems: 'center' },
  links: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 20, paddingVertical: 8 },
});
