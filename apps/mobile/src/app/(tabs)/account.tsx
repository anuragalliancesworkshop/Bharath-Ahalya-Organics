// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

import Constants from 'expo-constants';
import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, Card, Field, Header, Loading, Notice, Screen } from '@/components/ui';
import { displayPhone, friendlyError } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth';
import { useCart } from '@/providers/cart';
import { colors, fonts } from '@/theme';

export default function Account() {
  const { session, profile, refreshProfile, signOut } = useAuth();
  const cart = useCart();

  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [area, setArea] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    setName(profile?.full_name ?? '');
    setAddress(profile?.address ?? '');
    setArea(profile?.area ?? '');
  }, [profile]);

  async function save() {
    if (!session) return;
    setMsg(null);
    setSaving(true);
    const { error } = await supabase
      .from('profiles')
      .update({ full_name: name.trim(), address: address.trim() || null, area: area.trim() || null })
      .eq('id', session.user.id);
    setSaving(false);
    if (error) setMsg({ tone: 'error', text: friendlyError(error.message) });
    else {
      setMsg({ tone: 'success', text: 'Saved. We’ll use these details for your next delivery.' });
      refreshProfile(); // in the background; the form already shows what was saved
    }
  }

  async function doSignOut() {
    setSigningOut(true);
    cart.clear();
    await signOut(); // the app then switches to the sign-in screen
  }

  async function deleteAccount() {
    // Two taps, so nobody deletes their account by accident.
    if (!confirmDelete) return setConfirmDelete(true);
    setDeleting(true);
    const { error } = await supabase.rpc('delete_my_account');
    if (error) {
      setDeleting(false);
      setConfirmDelete(false);
      return setMsg({ tone: 'error', text: friendlyError(error.message) });
    }
    cart.clear();
    // The account no longer exists on the server, so just forget the session on this device.
    await supabase.auth.signOut({ scope: 'local' });
  }

  return (
    <Screen>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={st.wrap} keyboardShouldPersistTaps="handled">
          <Header title="Account" />

          <View style={st.body}>
            {!profile ? (
              <Loading label="Loading your details…" />
            ) : (
              <>
                {/* The mobile number is the account's ID (owner's request): shown here, not above the title. */}
                <Card style={{ gap: 6 }}>
                  <Text style={st.label}>Your ID</Text>
                  <Text style={st.phone}>{profile.phone ? displayPhone(profile.phone) : '–'}</Text>
                  <Text style={st.muted}>Your mobile number is your ID. You sign in with it, so it can’t be changed here.</Text>
                </Card>

                <Card style={{ gap: 14 }}>
                  <Text style={st.section}>Delivery details</Text>
                  <Field label="Name" value={name} onChangeText={setName} autoComplete="name" />
                  <Field label="Address" value={address} onChangeText={setAddress} multiline placeholder="House no., street, landmark" />
                  <Field label="Area / locality" value={area} onChangeText={setArea} placeholder="e.g. Jayanagar" />
                  {msg ? <Notice tone={msg.tone} text={msg.text} /> : null}
                  <Button title={saving ? 'Saving…' : 'Save details'} onPress={save} loading={saving} />
                </Card>
              </>
            )}

            <Button
              title={signingOut ? 'Signing out…' : 'Sign out'}
              variant="ghost"
              icon="log-out-outline"
              onPress={doSignOut}
              loading={signingOut}
            />

            <Card style={{ gap: 10 }}>
              <Text style={st.section}>Delete account</Text>
              <Text style={st.muted}>
                Permanently removes your login, delivery details and order history. This can’t be undone.
              </Text>
              {confirmDelete ? <Notice text="Tap the button again to permanently delete your account." /> : null}
              <Button
                title={confirmDelete ? 'Yes, delete my account' : 'Delete my account'}
                variant="danger"
                icon="trash-outline"
                onPress={deleteAccount}
                loading={deleting}
              />
            </Card>

            <View style={{ alignItems: 'center', gap: 6, marginTop: 8 }}>
              <Text style={st.muted}>Ahalya Organics · v{Constants.expoConfig?.version ?? '1.0.0'}</Text>
              <Link href="/privacy" style={st.link}>
                Privacy policy
              </Link>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const st = StyleSheet.create({
  wrap: { paddingBottom: 40, maxWidth: 560, width: '100%', alignSelf: 'center' },
  body: { paddingHorizontal: 20, gap: 16 },
  section: { fontFamily: fonts.displayBold, fontSize: 18, color: colors.forest900 },
  label: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.forest800 },
  phone: { fontFamily: fonts.displayBold, fontSize: 22, color: colors.forest900, letterSpacing: 0.5 },
  muted: { fontFamily: fonts.body, fontSize: 13, color: colors.inkSoft, lineHeight: 18 },
  link: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.forest700, textDecorationLine: 'underline' },
});
