// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// Layout for plain text pages (privacy policy, account deletion) that anyone can open, signed in or not.

import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Credit, Screen } from '@/components/ui';
import { colors, fonts } from '@/theme';

export function DocPage({ title, updated, children }: { title: string; updated?: string; children: ReactNode }) {
  return (
    <Screen edges={['top', 'bottom']}>
      <View style={st.bar}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          hitSlop={10}
          style={st.back}
          accessibilityLabel="Back">
          <Ionicons name="arrow-back" size={22} color={colors.forest800} />
        </Pressable>
        <Text style={st.barTitle}>{title}</Text>
      </View>
      <ScrollView contentContainerStyle={st.wrap}>
        {updated ? <Text style={st.updated}>Last updated {updated}</Text> : null}
        {children}
        <Credit style={{ marginTop: 24 }} />
      </ScrollView>
    </Screen>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={st.h2}>{title}</Text>
      {children}
    </View>
  );
}

export function P({ children }: { children: ReactNode }) {
  return <Text style={st.p}>{children}</Text>;
}

export function Bullet({ children }: { children: ReactNode }) {
  return (
    <View style={st.bulletRow}>
      <Text style={st.p}>•</Text>
      <Text style={[st.p, { flex: 1 }]}>{children}</Text>
    </View>
  );
}

export function B({ children }: { children: ReactNode }) {
  return <Text style={{ fontFamily: fonts.bodyBold }}>{children}</Text>;
}

const st = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 10 },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.cream50, alignItems: 'center', justifyContent: 'center' },
  barTitle: { fontFamily: fonts.display, fontSize: 24, color: colors.forest900 },
  wrap: { padding: 20, gap: 20, paddingBottom: 40, maxWidth: 680, width: '100%', alignSelf: 'center' },
  updated: { fontFamily: fonts.body, fontSize: 13, color: colors.inkSoft },
  h2: { fontFamily: fonts.displayBold, fontSize: 19, color: colors.forest900 },
  p: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.ink },
  bulletRow: { flexDirection: 'row', gap: 8, paddingLeft: 4 },
});
