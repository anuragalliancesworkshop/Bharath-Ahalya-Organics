// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// Privacy policy. Public (no sign-in needed): Google Play links to it at <appUrl>/privacy.

import { farm } from '@ahalya/brand/farm';
import { Link } from 'expo-router';
import { Linking, Text } from 'react-native';

import { B, Bullet, DocPage, P, Section } from '@/components/doc-page';
import { Loading } from '@/components/ui';
import { useSettings } from '@/lib/useSettings';
import { colors, fonts, themed } from '@/theme';

const st = themed(() => ({ link: { fontFamily: fonts.bodyBold, color: colors.forest700, textDecorationLine: 'underline' as const } }));

export default function Privacy() {
  // Contact details come from the database (Farm → Settings), not the code.
  const { settings, loaded } = useSettings();
  const { contact_email: email, contact_phone: phone, location } = settings;

  return (
    <DocPage title="Privacy policy" updated="7 December 2026">
      <P>
        {farm.name} is {farm.farmer.name}’s natural farm{location ? ` in ${location}` : ''}. This app lets you order produce
        from the farm. This page explains what the app collects, why, who can see it, and how to delete it.
      </P>

      <Section title="What we collect">
        <Bullet>
          <B>Your account:</B> your name and mobile number. You sign in with your mobile number alone; we don’t ask for an
          email address, a password or an SMS code. If you ask {farm.farmer.name.split(' ')[0]} in person, he can set up
          the account for you with your name, mobile number and pin code. (The farm’s own admins also set a password,
          which is stored securely, hashed, by our sign-in provider.)
        </Bullet>
        <Bullet>
          <B>Delivery details:</B> address, area, pin code, the mobile number for delivery, and any note you add to an order.
          If you choose to, a Google Maps link to your home that you paste in yourself.
        </Bullet>
        <Bullet>
          <B>Your orders:</B> what you ordered and how much, the delivery area and any date and time you chose, the delivery
          fee, the prices at the time, the order’s status and when you ordered.
        </Bullet>
        <P>
          The app does not collect payment details, contacts or photos, and never reads your phone’s location (a map link is
          only what you paste in). It has no ads, no analytics and no tracking.
        </P>
      </Section>

      <Section title="Why">
        <P>Only to take your orders, deliver them, and contact you about them.</P>
      </Section>

      <Section title="Who can see it">
        <Bullet>
          {farm.farmer.name.split(' ')[0]} sees your name, mobile number, address, pin code, map link (if you added one), note
          and orders, so he can deliver them and call you if needed.
        </Bullet>
        <Bullet>
          Everything is stored with Supabase, our database provider, on servers in India (Mumbai), and is sent over
          encrypted (HTTPS) connections.
        </Bullet>
        <Bullet>We never sell your data or share it with anyone else.</Bullet>
        <Bullet>
          If you tap <B>Chat with Bharath</B> on an order, WhatsApp opens with your order typed out. Anything you send there is
          covered by WhatsApp’s own privacy policy.
        </Bullet>
      </Section>

      <Section title="On your device">
        <P>
          The Android app keeps you signed in on your phone until you tap <B>Sign out</B>. On the website you stay signed in
          only until you reload or close the page. Your cart is kept on your device (or in your browser) until you order or
          sign out.
        </P>
      </Section>

      <Section title="How long we keep it">
        <P>
          For as long as you have an account. You can change your details at any time in the <B>Account</B> tab. After you
          delete your account, we keep only your mobile number, marked as deleted, so you can come back.
        </P>
      </Section>

      <Section title="Deleting your account">
        <P>
          In the app, open <B>Account</B> and tap <B>Delete my account</B>. This permanently erases your name, delivery details
          and order history straight away. Only your mobile number is kept, marked as deleted: sign in with it again to start
          afresh.{' '}
          <Link href="/delete-account" style={st.link}>
            More about deleting your account
          </Link>
        </P>
      </Section>

      <Section title="Children">
        <P>The app is meant for adults ordering for their household, not for children.</P>
      </Section>

      <Section title="Contact">
        {!loaded ? (
          <Loading inline label="Loading contact details…" />
        ) : email ? (
          <P>
            Questions about your data? Email{' '}
            <Text style={st.link} onPress={() => Linking.openURL(`mailto:${email}`)}>
              {email}
            </Text>
            .
          </P>
        ) : phone ? (
          <P>Questions about your data? Call or WhatsApp {phone}.</P>
        ) : null}
      </Section>

      <Section title="Changes">
        <P>If this policy changes, we’ll update this page and the date at the top.</P>
      </Section>
    </DocPage>
  );
}
