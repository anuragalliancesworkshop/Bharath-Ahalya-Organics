// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

import Ionicons from '@expo/vector-icons/Ionicons';
import Constants from 'expo-constants';
import { Link } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, Text, View } from 'react-native';

import { Button, Card, Field, Header, Loading, Notice, Screen } from '@/components/ui';
import { displayPhone, friendlyError } from '@/lib/format';
import { cleanPincode, mapsLink } from '@/lib/location';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth';
import { useCart } from '@/providers/cart';
import { colors, fonts, radius, setThemeMode, themed, useThemeMode } from '@/theme';

/**
 * Light / dark, at the top right of Account (owner's request, 2026-12-06): a sun and a moon, with the
 * knob on the one in use. Remembered on this device; light is the default.
 */
function ThemeSwitch() {
  const dark = useThemeMode() === 'dark';
  return (
    <Pressable
      accessibilityRole="switch"
      // aria-checked, not accessibilityState: react-native-web only passes the former on to the page
      aria-checked={dark}
      accessibilityLabel="Dark mode"
      onPress={() => setThemeMode(dark ? 'light' : 'dark')}
      hitSlop={6}
      style={({ pressed }) => [st.track, pressed && { opacity: 0.8 }]}>
      {(['light', 'dark'] as const).map((side) => {
        const on = (side === 'dark') === dark;
        return (
          <View key={side} style={[st.knob, on && st.knobOn]}>
            <Ionicons name={side === 'dark' ? 'moon' : 'sunny'} size={17} color={on ? colors.cream50 : colors.inkSoft} />
          </View>
        );
      })}
    </Pressable>
  );
}

export default function Account() {
  const { session, profile, refreshProfile, signOut } = useAuth();
  const cart = useCart();

  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [area, setArea] = useState('');
  const [pincode, setPincode] = useState('');
  const [mapUrl, setMapUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  // Pin code and map link show once the database has their columns (schema.sql, 2026-12-06).
  const hasPin = profile?.pincode !== undefined;
  const hasMap = profile?.location_url !== undefined;

  // The form follows the profile (first load, a save here, checkout's changes), except while it has
  // edits not saved yet: a refresh landing mid-typing would otherwise wipe them.
  const edited = useRef(false);
  const edit = (set: (v: string) => void) => (v: string) => {
    edited.current = true;
    set(v);
  };

  useEffect(() => {
    if (edited.current) return;
    setName(profile?.full_name ?? '');
    setAddress(profile?.address ?? '');
    setArea(profile?.area ?? '');
    setPincode(profile?.pincode ?? '');
    setMapUrl(profile?.location_url ?? '');
  }, [profile]);

  async function save() {
    if (!session) return;
    setMsg(null);
    // Mandatory for every customer (owner's rule, 2026-12-06); the map link is up to them.
    const pin = cleanPincode(pincode);
    if (hasPin && !pin) return setMsg({ tone: 'error', text: 'Please enter your 6-digit pin code.' });
    const link = mapsLink(mapUrl);
    if (hasMap && link === null) {
      return setMsg({ tone: 'error', text: 'That isn’t a Google Maps link. In Google Maps, tap your home, then Share → Copy link, and paste it here.' });
    }
    setSaving(true);
    const { error } = await supabase
      .from('profiles')
      .update({
        full_name: name.trim(),
        address: address.trim() || null,
        area: area.trim() || null,
        ...(hasPin ? { pincode: pin } : {}),
        ...(hasMap ? { location_url: link || null } : {}),
      })
      .eq('id', session.user.id);
    setSaving(false);
    if (error) setMsg({ tone: 'error', text: friendlyError(error.message) });
    else {
      edited.current = false;
      if (hasPin && pin) setPincode(pin);
      if (hasMap) setMapUrl(link ?? '');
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
          <Header title="Account" right={<ThemeSwitch />} />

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
                  <Field label="Name" value={name} onChangeText={edit(setName)} autoComplete="name" />
                  <Field label="Address" value={address} onChangeText={edit(setAddress)} multiline placeholder="House no., street, landmark" />
                  <Field label="Area / locality" value={area} onChangeText={edit(setArea)} placeholder="e.g. Jayanagar" />
                  {hasPin ? (
                    <Field
                      label="Pin code"
                      value={pincode}
                      onChangeText={edit(setPincode)}
                      placeholder="6 digits, e.g. 562160"
                      keyboardType="number-pad"
                      autoComplete="postal-code"
                      textContentType="postalCode"
                      maxLength={7}
                    />
                  ) : null}
                  {hasMap ? (
                    <View style={{ gap: 6 }}>
                      <Field
                        label="Your home on Google Maps (optional)"
                        value={mapUrl}
                        onChangeText={edit(setMapUrl)}
                        placeholder="Paste the link, e.g. https://maps.app.goo.gl/…"
                        autoCapitalize="none"
                        autoCorrect={false}
                        keyboardType="url"
                        hint="In Google Maps, press and hold on your home (or tap the blue dot), tap Share, then Copy link, and paste it here. Bharath then finds you easily."
                      />
                      {profile.location_url ? (
                        <Pressable
                          onPress={() => Linking.openURL(profile.location_url!)}
                          style={st.mapCheck}
                          accessibilityRole="link"
                          accessibilityLabel="Check your saved location in Google Maps">
                          <Ionicons name="location" size={16} color={colors.forest700} />
                          <Text style={st.link}>Check it in Google Maps</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  ) : null}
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

const st = themed(() => ({
  wrap: { paddingBottom: 40, maxWidth: 560, width: '100%', alignSelf: 'center' },
  body: { paddingHorizontal: 20, gap: 16 },
  section: { fontFamily: fonts.displayBold, fontSize: 18, color: colors.forest900 },
  label: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.forest800 },
  phone: { fontFamily: fonts.displayBold, fontSize: 22, color: colors.forest900, letterSpacing: 0.5 },
  muted: { fontFamily: fonts.body, fontSize: 13, color: colors.inkSoft, lineHeight: 18 },
  link: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.forest700, textDecorationLine: 'underline' },
  mapCheck: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  track: { flexDirection: 'row', gap: 2, padding: 3, marginBottom: 2, borderRadius: radius.pill, backgroundColor: colors.cream200, borderWidth: 1, borderColor: colors.cream300 },
  knob: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  knobOn: { backgroundColor: colors.forest800 },
}));
