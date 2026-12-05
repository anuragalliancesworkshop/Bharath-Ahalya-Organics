// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

import Ionicons from '@expo/vector-icons/Ionicons';
import { Link, router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, Credit, Field, Notice, Screen } from '@/components/ui';
import { friendlyError } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { colors, fonts } from '@/theme';

export default function SignUp() {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    setError(null);
    const digits = phone.replace(/\D/g, '');
    if (!name.trim()) return setError('Please tell us your name.');
    if (digits.length < 10) return setError('Please enter a 10-digit mobile number.');
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Please enter a valid email address.');
    if (password.length < 6) return setError('Password must be at least 6 characters.');

    setBusy(true);
    const { error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      // Saved into the customer's profile automatically (see handle_new_user in schema.sql).
      options: { data: { full_name: name.trim(), phone: digits.slice(-10) } },
    });
    setBusy(false);
    if (error) setError(friendlyError(error.message));
  }

  return (
    <Screen edges={['top', 'bottom']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={st.wrap} keyboardShouldPersistTaps="handled">
          <Pressable onPress={() => router.back()} hitSlop={10} style={st.back} accessibilityLabel="Back">
            <Ionicons name="arrow-back" size={22} color={colors.forest800} />
          </Pressable>

          <Text style={st.title}>Create your account</Text>
          <Text style={st.sub}>Takes 30 seconds. We only use your details to deliver your order.</Text>

          <View style={st.form}>
            <Field label="Your name" value={name} onChangeText={setName} placeholder="Full name" autoComplete="name" textContentType="name" />
            <Field label="Mobile number" value={phone} onChangeText={setPhone} placeholder="10-digit number" keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" maxLength={14} />
            <Field label="Email" value={email} onChangeText={setEmail} placeholder="you@gmail.com" autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
            <Field label="Password" value={password} onChangeText={setPassword} placeholder="At least 6 characters" secureTextEntry autoComplete="new-password" textContentType="newPassword" onSubmitEditing={create} />
            {error ? <Notice text={error} /> : null}
            <Button title="Create account" variant="sun" onPress={create} loading={busy} />
            <Text style={st.legal}>
              How we use your details:{' '}
              <Link href="/privacy" style={st.legalLink}>
                Privacy policy
              </Link>
            </Text>
          </View>

          <Credit style={{ marginTop: 28 }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const st = StyleSheet.create({
  wrap: { flexGrow: 1, padding: 24, maxWidth: 480, width: '100%', alignSelf: 'center' },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.cream50, alignItems: 'center', justifyContent: 'center', marginBottom: 20 },
  title: { fontFamily: fonts.display, fontSize: 30, color: colors.forest900 },
  sub: { fontFamily: fonts.body, fontSize: 15, color: colors.inkSoft, marginTop: 6, marginBottom: 24 },
  form: { gap: 14 },
  legal: { fontFamily: fonts.body, fontSize: 13, color: colors.inkSoft, textAlign: 'center' },
  legalLink: { fontFamily: fonts.bodyBold, color: colors.forest700, textDecorationLine: 'underline' },
});
