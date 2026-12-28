import React, { useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { fetchPage } from '../lib/scraper';
import { useSettings } from '../hooks/useSettings';
import { ReplyComposer } from './ReplyComposer';

export function TipReplies({ path, id }: { path: string; id: string }) {
  const { colors } = useSettings();
  const [open, setOpen] = useState(false);
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ['tipReplies', id], enabled: open,
    queryFn: async () => {
      const $ = await fetchPage(`/get/comson?id=${id}`);
      return $('li').toArray().map(el => {
        const row = $(el).clone();
        row.find('script,style,form').remove();
        return row.text().trim().replace(/\s+/g, ' ');
      }).filter(Boolean);
    },
  });
  return <View>
    <TouchableOpacity accessibilityRole="button" onPress={() => setOpen(!open)} style={{ paddingVertical: 12 }}><Text style={{ color: colors.primary }}>{open ? '收起回复' : '查看 / 回复评论'}</Text></TouchableOpacity>
    {open && <>
      {isFetching && <Text style={{ color: colors.textSecondary }}>正在加载回复…</Text>}
      {!!error && <TouchableOpacity onPress={() => void refetch()}><Text style={{ color: colors.primary }}>回复加载失败，点击重试</Text></TouchableOpacity>}
      {data?.map((text, index) => <Text key={index} style={{ color: colors.text, lineHeight: 22, marginVertical: 6 }}>{text}</Text>)}
      <ReplyComposer path={path} parentId={id} onPosted={async () => { const result = await refetch(); if (result.error) throw result.error; }} />
    </>}
  </View>;
}
