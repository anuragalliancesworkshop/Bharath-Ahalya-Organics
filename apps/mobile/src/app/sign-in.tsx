// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// One screen for everyone: enter your mobile number. An existing account signs straight in,
// a new number gets "Create your account" (a name and pin code), and a farm admin is asked for their password.

import { Link } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';

import { Button, Field, Logo, Notice, Screen } from '@/components/ui';
import { displayPhone, friendlyError } from '@/lib/format';
import { cleanPincode, PIN_START } from '@/lib/location';
import { loginKind, signInWithPhone, signUpWithPhone, tenDigitPhone, trySignInWithPhone } from '@/lib/phoneAuth';
import { colors, fonts, themed } from '@/theme';

type Step = 'phone' | 'new' | 'password';

export default function SignIn() {
  const [step, setStep] = useState<Step>('phone');
  const [phoneInput, setPhoneInput] = useState('');
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [pincode, setPincode] = useState(PIN_START);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A task resolves true once signed in: the navigator then switches to the shop by itself, so the
  // spinner stays until it does (no flash of the idle button in between).
  async function run(task: () => Promise<boolean>) {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      if (!(await task())) setBusy(false);
    } catch (e) {
      setError(friendlyError((e as Error)?.message));
      setBusy(false);
    }
  }

  const next = () =>
    run(async () => {
      const ten = tenDigitPhone(phoneInput);
      if (!ten) throw new Error('Please enter your 10-digit mobile number.');
      setPhone(ten);
      // Both at once: a new number (or an admin) then needs no second trip to the server.
      const kindLater = loginKind(ten).catch((e: unknown) => (e instanceof Error ? e : new Error(String(e))));
      if (await trySignInWithPhone(ten)) return true; // returning customer: signed in
      const kind = await kindLater;
      if (kind instanceof Error) throw kind;
      if (kind === 'invalid') throw new Error('Please enter your 10-digit mobile number.');
      if (kind === 'phone') {
        await signInWithPhone(ten);
        return true;
      }
      setStep(kind);
      return false;
    });

  const create = () =>
    run(async () => {
      if (!name.trim()) throw new Error('Please tell us your name.');
      // Every customer needs a pin code, so the farm knows which area they're in (owner's rule, 2026-12-06).
      const pin = cleanPincode(pincode);
      if (!pin) throw new Error('Please enter your 6-digit pin code. It starts with 56.');
      await signUpWithPhone(phone, name.trim(), pin);
      return true;
    });

  const signInAdmin = () =>
    run(async () => {
      if (!password) throw new Error('Please enter your password.');
      await signInWithPhone(phone, password);
      return true;
    });

  function changeNumber() {
    setStep('phone');
    setPassword('');
    setError(null);
  }

  return (
    <Screen edges={['top', 'bottom']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={st.wrap} keyboardShouldPersistTaps="handled">
          <View style={st.brand}>
            <Logo size={step === 'phone' ? 112 : 72} />
            {step === 'phone' ? (
              <>
                <Text style={st.tag}>FARM TO FAMILY</Text>
                <Text style={st.title}>
                  Welcome to{'\n'}
                  <Text style={st.titleEm}>Ahalya Organics</Text>
                </Text>
                <Text style={st.sub}>Naturally grown by Bharath, harvested for your family.</Text>
              </>
            ) : (
              <>
                <Text style={[st.title, { marginTop: 14 }]}>{step === 'new' ? 'Create your account' : 'Farm admin'}</Text>
                <View style={st.numberRow}>
                  <Text style={st.number}>{displayPhone(phone)}</Text>
                  <Pressable onPress={changeNumber} hitSlop={8} accessibilityRole="button">
                    <Text style={st.change}>Change</Text>
                  </Pressable>
                </View>
              </>
            )}
          </View>

          <View style={st.form}>
            {step === 'phone' ? (
              <>
                <Field
                  label="Mobile number"
                  value={phoneInput}
                  onChangeText={setPhoneInput}
                  placeholder="10-digit number"
                  keyboardType="phone-pad"
                  autoComplete="tel"
                  textContentType="telephoneNumber"
                  maxLength={16}
                  onSubmitEditing={next}
                  hint="New here? We’ll create your account."
                />
                {error ? <Notice text={error} /> : null}
                <Button title={busy ? 'Checking your number…' : 'Continue'} onPress={next} loading={busy} />
              </>
            ) : step === 'new' ? (
              <>
                <Text style={st.lead}>This number is new to us. Tell us your name and pin code to create your account.</Text>
                <Field
                  label="Your name"
                  value={name}
                  onChangeText={setName}
                  placeholder="Full name"
                  autoComplete="name"
                  textContentType="name"
                />
                <Field
                  label="Pin code"
                  value={pincode}
                  onChangeText={setPincode}
                  placeholder="6 digits, e.g. 562160"
                  keyboardType="number-pad"
                  autoComplete="postal-code"
                  textContentType="postalCode"
                  maxLength={8}
                  onSubmitEditing={create}
                  hint="Where we deliver to. You can add your address later."
                />
                {error ? <Notice text={error} /> : null}
                <Button title={busy ? 'Creating your account…' : 'Create account'} variant="sun" onPress={create} loading={busy} />
              </>
            ) : (
              <>
                <Field
                  label="Password"
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Your admin password"
                  secureTextEntry
                  autoComplete="current-password"
                  textContentType="password"
                  onSubmitEditing={signInAdmin}
                  hint="Forgot it? Ask another farm admin to remove you and add you again in Farm → Settings. That clears it."
                />
                {error ? <Notice text={error} /> : null}
                <Button title={busy ? 'Signing in…' : 'Sign in'} onPress={signInAdmin} loading={busy} />
              </>
            )}

            <Text style={st.legal}>
              How we use your details:{' '}
              <Link href="/privacy" style={st.legalLink}>
                Privacy policy
              </Link>
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const st = themed(() => ({
  wrap: { flexGrow: 1, justifyContent: 'center', padding: 24, maxWidth: 480, width: '100%', alignSelf: 'center' },
  brand: { alignItems: 'center', marginBottom: 28 },
  tag: { fontFamily: fonts.bodyBold, letterSpacing: 3, fontSize: 12, color: colors.forest600, marginTop: 16 },
  title: { fontFamily: fonts.display, fontSize: 32, color: colors.forest900, textAlign: 'center', marginTop: 6, lineHeight: 36 },
  titleEm: { fontFamily: fonts.displayItalic, color: colors.forest600 },
  sub: { fontFamily: fonts.body, fontSize: 15, color: colors.inkSoft, textAlign: 'center', marginTop: 10 },
  numberRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 },
  number: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.forest800 },
  change: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.forest700, textDecorationLine: 'underline' },
  lead: { fontFamily: fonts.body, fontSize: 15, color: colors.inkSoft, lineHeight: 21 },
  form: { gap: 14 },
  legal: { fontFamily: fonts.body, fontSize: 13, color: colors.inkSoft, textAlign: 'center', marginTop: 6 },
  legalLink: { fontFamily: fonts.bodyBold, color: colors.forest700, textDecorationLine: 'underline' },
}));
