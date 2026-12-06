// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// How to delete your account. Public (no sign-in needed): Google Play requires a web link to this,
// at <appUrl>/delete-account.

import { farm } from '@ahalya/brand/farm';
import { router } from 'expo-router';
import { Linking, Text } from 'react-native';

import { B, Bullet, DocPage, P, Section } from '@/components/doc-page';
import { Button, Loading } from '@/components/ui';
import { useSettings } from '@/lib/useSettings';
import { useAuth } from '@/providers/auth';
import { colors, fonts, themed } from '@/theme';

const st = themed(() => ({ link: { fontFamily: fonts.bodyBold, color: colors.forest700, textDecorationLine: 'underline' as const } }));

export default function DeleteAccount() {
  const { session } = useAuth();
  // Contact details come from the database (Farm → Settings), not the code.
  const { settings, loaded } = useSettings();
  const { contact_email: email, contact_phone: phone } = settings;

  return (
    <DocPage title="Delete your account">
      <P>
        You can delete your {farm.name} account and all its data at any time, from the Android app or from this website (
        {farm.appUrl.replace('https://', '')}).
      </P>

      <Section title="How">
        <Bullet>Sign in to the app or the website with your mobile number.</Bullet>
        <Bullet>
          Open the <B>Account</B> tab.
        </Bullet>
        <Bullet>
          Tap <B>Delete my account</B>, then <B>Yes, delete my account</B> to confirm.
        </Bullet>
      </Section>

      <Section title="What gets deleted">
        <P>
          Your account (name and mobile number), your delivery address and your whole order history. It’s deleted permanently
          and straight away. Nothing is kept.
        </P>
      </Section>

      <Section title="Can’t sign in?">
        {!loaded ? (
          <Loading inline label="Loading contact details…" />
        ) : email ? (
          <P>
            Email{' '}
            <Text style={st.link} onPress={() => Linking.openURL(`mailto:${email}?subject=Delete my account`)}>
              {email}
            </Text>{' '}
            with the mobile number on your account, and we’ll delete it for you.
          </P>
        ) : phone ? (
          <P>Call or WhatsApp {phone} from the mobile number on your account, and we’ll delete it for you.</P>
        ) : null}
      </Section>

      <Button
        title={session ? 'Go to my account' : 'Sign in'}
        icon={session ? 'person-circle-outline' : 'log-in-outline'}
        onPress={() => router.navigate(session ? '/account' : '/sign-in')}
      />
    </DocPage>
  );
}
