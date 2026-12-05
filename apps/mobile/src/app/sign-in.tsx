// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

import { Link } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, Credit, Field, Logo, Notice, Screen } from '@/components/ui';
import { friendlyError } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { colors, fonts } from '@/theme';

export default function SignIn() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signIn() {
    setError(null);
    if (!email.trim() || !password) return setError('Enter your email and password.');
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) setError(friendlyError(error.message));
    // On success the navigator switches to the shop automatically.
  }

  return (
    <Screen edges={['top', 'bottom']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={st.wrap} keyboardShouldPersistTaps="handled">
          <View style={st.brand}>
            <Logo size={112} />
            <Text style={st.tag}>FARM TO FAMILY</Text>
            <Text style={st.title}>
              Welcome to{'\n'}
              <Text style={st.titleEm}>Ahalya Organics</Text>
            </Text>
            <Text style={st.sub}>Naturally grown by Bharath, harvested for your family.</Text>
          </View>

          <View style={st.form}>
            <Field
              label="Email"
              value={email}
              onChangeText={setEmail}
              placeholder="you@gmail.com"
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
            />
            <Field
              label="Password"
              value={password}
              onChangeText={setPassword}
              placeholder="Your password"
              secureTextEntry
              autoComplete="current-password"
              textContentType="password"
              onSubmitEditing={signIn}
            />
            {error ? <Notice text={error} /> : null}
            <Button title="Sign in" onPress={signIn} loading={busy} />
            <Link href="/sign-up" asChild>
              <Button title="New here? Create an account" variant="ghost" />
            </Link>
          </View>

          <Credit style={{ marginTop: 28 }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const st = StyleSheet.create({
  wrap: { flexGrow: 1, justifyContent: 'center', padding: 24, maxWidth: 480, width: '100%', alignSelf: 'center' },
  brand: { alignItems: 'center', marginBottom: 28 },
  tag: { fontFamily: fonts.bodyBold, letterSpacing: 3, fontSize: 12, color: colors.forest600, marginTop: 16 },
  title: { fontFamily: fonts.display, fontSize: 32, color: colors.forest900, textAlign: 'center', marginTop: 6, lineHeight: 36 },
  titleEm: { fontFamily: fonts.displayItalic, color: colors.forest600 },
  sub: { fontFamily: fonts.body, fontSize: 15, color: colors.inkSoft, textAlign: 'center', marginTop: 10 },
  form: { gap: 14 },
});
