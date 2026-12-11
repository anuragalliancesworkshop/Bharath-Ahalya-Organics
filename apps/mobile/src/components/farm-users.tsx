// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// Farm → Users (owner's requests, 2026-12-06), two parts:
//  • Territories: every account, grouped by its pin code into the farm's territories (Sogalapalya,
//    Channapatna, Ramanagara, Bangalore…), with name, number (tap to call) and, if they added one, a
//    pin that opens their home in Google Maps. Admins add territories and change their pin codes here.
//  • Create account: for someone Bharath meets in person: name, number, pin code, and what they want,
//    which becomes their order, already accepted (lib/farmAccounts.ts).

import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState, type ComponentProps, type ReactNode } from 'react';
import { Linking, Pressable, ScrollView, Text, View, type ViewStyle } from 'react-native';

import { Button, Chip, Field, Loading, Notice } from '@/components/ui';
import { feeLabel } from '@/lib/delivery';
import { createCustomer } from '@/lib/farmAccounts';
import { displayPhone, friendlyError, money, perUnit, qtyLabel } from '@/lib/format';
import { byTerritory, cleanPincode, parsePincodes, PIN_START, territoryOf } from '@/lib/location';
import { tenDigitPhone } from '@/lib/phoneAuth';
import { lessQty, moreQty } from '@/lib/quantity';
import { supabase } from '@/lib/supabase';
import type { Product, Profile, Territory } from '@/lib/types';
import { useCategories, useProducts, useZones } from '@/lib/useProducts';
import { useAuth } from '@/providers/auth';
import { colors, fonts, radius, themed } from '@/theme';

type Msg = { tone: 'success' | 'error'; text: string } | null;
type Pane = 'territories' | 'create';

/** Every account and every territory (admins only: the database gives anyone else just themselves). */
function usePeople() {
  const [people, setPeople] = useState<Profile[]>([]);
  const [territories, setTerritories] = useState<Territory[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [p, t] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('territories').select('*').order('sort_order').order('id'),
    ]);
    const failed = p.error ?? t.error;
    setError(failed ? friendlyError(failed.message) : null);
    // Deleted accounts hold only a number (owner's rule, 2026-12-07): not someone to deliver to.
    if (!p.error) setPeople(((p.data ?? []) as Profile[]).filter((person) => person.deleted !== 1));
    if (!t.error) setTerritories((t.data ?? []) as Territory[]);
    setLoaded(true);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  return { people, territories, loaded, error, reload: load };
}

export function UsersAdmin({ scrollStyle }: { scrollStyle?: ViewStyle }) {
  const [pane, setPane] = useState<Pane>('territories');
  const data = usePeople();

  return (
    <ScrollView style={scrollStyle} contentContainerStyle={st.list} keyboardShouldPersistTaps="handled">
      <View style={st.panes} accessibilityRole="tablist" aria-label="Users">
        <PaneButton icon="map-outline" label="Territories" active={pane === 'territories'} onPress={() => setPane('territories')} />
        <PaneButton icon="person-add-outline" label="Create account" active={pane === 'create'} onPress={() => setPane('create')} />
      </View>
      {pane === 'territories' ? (
        <Territories {...data} />
      ) : (
        <CreateAccount territories={data.territories} onCreated={data.reload} />
      )}
    </ScrollView>
  );
}

function PaneButton({ icon, label, active, onPress }: { icon: ComponentProps<typeof Ionicons>['name']; label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      aria-selected={active}
      style={({ pressed }) => [st.pane, active && st.paneOn, pressed && { opacity: 0.85 }]}>
      <Ionicons name={icon} size={20} color={active ? colors.cream50 : colors.forest800} />
      <Text style={[st.paneText, active && { color: colors.cream50 }]}>{label}</Text>
    </Pressable>
  );
}

/* ── Territories ──────────────────────────────────────── */

/** "562160 · 562108", with a short code shown as covering more: "560…" */
const pinList = (pins: string[]) => (pins.length ? pins.map((p) => (p.length < 6 ? `${p}…` : p)).join(' · ') : 'No pin codes yet');
const peopleCount = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;

function Territories({ people, territories, loaded, error, reload }: ReturnType<typeof usePeople>) {
  const [open, setOpen] = useState<number | 'other' | 'all' | null>(null);
  const { groups, otherPins, noPin } = useMemo(() => byTerritory(people, territories), [people, territories]);
  const toggle = (key: number | 'other' | 'all') => setOpen((o) => (o === key ? null : key));

  if (!loaded) return <Loading label="Loading accounts…" />;
  return (
    <>
      <Text style={st.muted}>
        {peopleCount(people.length)} with an account, grouped by their pin code. Tap a territory to see who’s there; the pin opens their
        home in Google Maps.
      </Text>
      {error ? <Notice text={error} /> : null}
      <Group
        icon="people"
        title="All"
        subtitle="Every account, in and out of a territory"
        count={people.length}
        open={open === 'all'}
        onToggle={() => toggle('all')}>
        {people.length ? people.map((p) => <PersonRow key={p.id} person={p} />) : <Text style={st.muted}>No one here yet.</Text>}
      </Group>
      {territories.map((t) => (
        <TerritoryCard
          key={`${t.id}:${t.name}:${t.pincodes.join(',')}`}
          territory={t}
          people={groups.get(t.id) ?? []}
          open={open === t.id}
          onToggle={() => toggle(t.id)}
          onSaved={reload}
        />
      ))}
      {otherPins.length || noPin.length ? (
        <Group
          icon="help-circle"
          title="Not in a territory"
          subtitle={otherPins.length ? `Pin codes: ${[...new Set(otherPins.map((p) => p.pincode))].join(' · ')}` : 'No pin code yet'}
          count={otherPins.length + noPin.length}
          open={open === 'other'}
          onToggle={() => toggle('other')}
          muted>
          {otherPins.length ? (
            <Text style={st.muted}>Add these pin codes to a territory (Edit, under a territory) to sort these people.</Text>
          ) : null}
          {otherPins.map((p) => (
            <PersonRow key={p.id} person={p} />
          ))}
          {noPin.length ? <Text style={st.subhead}>No pin code yet</Text> : null}
          {noPin.map((p) => (
            <PersonRow key={p.id} person={p} />
          ))}
        </Group>
      ) : null}
      <TerritoryForm nextSort={(territories[territories.length - 1]?.sort_order ?? 0) + 10} onSaved={reload} />
    </>
  );
}

function Group({
  icon,
  title,
  subtitle,
  count,
  open,
  onToggle,
  muted,
  children,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  title: string;
  subtitle: string;
  count: number;
  open: boolean;
  onToggle: () => void;
  muted?: boolean;
  children: ReactNode;
}) {
  return (
    <View style={[st.terr, muted && st.terrMuted]}>
      <Pressable
        onPress={onToggle}
        style={st.terrHead}
        accessibilityRole="button"
        aria-expanded={open}
        accessibilityLabel={`${title}, ${peopleCount(count)}`}>
        <View style={[st.terrIcon, muted && { backgroundColor: colors.soil500 }]}>
          <Ionicons name={icon} size={18} color={colors.cream50} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={st.terrName}>{title}</Text>
          <Text style={st.muted} numberOfLines={1}>
            {subtitle}
          </Text>
        </View>
        <View style={st.count}>
          <Text style={st.countText}>{count}</Text>
        </View>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.forest700} />
      </Pressable>
      {open ? <View style={st.terrBody}>{children}</View> : null}
    </View>
  );
}

function TerritoryCard({
  territory,
  people,
  open,
  onToggle,
  onSaved,
}: {
  territory: Territory;
  people: Profile[];
  open: boolean;
  onToggle: () => void;
  onSaved: () => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  return (
    <Group icon="location" title={territory.name} subtitle={pinList(territory.pincodes)} count={people.length} open={open} onToggle={onToggle}>
      {people.length ? people.map((p) => <PersonRow key={p.id} person={p} />) : <Text style={st.muted}>No one here yet.</Text>}
      {editing ? (
        <TerritoryForm territory={territory} onSaved={onSaved} onCancel={() => setEditing(false)} />
      ) : (
        <Pressable onPress={() => setEditing(true)} style={st.addLink} accessibilityRole="button">
          <Ionicons name="create-outline" size={17} color={colors.forest700} />
          <Text style={st.link}>Edit {territory.name}</Text>
        </Pressable>
      )}
    </Group>
  );
}

/** One account: name, number (tap to call), address and pin code; the pin opens their map link. */
function PersonRow({ person }: { person: Profile }) {
  const name = person.full_name || 'No name';
  const where = [person.address, person.pincode ? `PIN ${person.pincode}` : null].filter(Boolean).join(' · ');
  return (
    <View style={st.person} testID="person-row">
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Text style={st.personName}>
          {name}
          {person.is_admin ? <Text style={st.adminTag}>{'  '}ADMIN</Text> : null}
        </Text>
        {where ? <Text style={st.muted}>{where}</Text> : null}
        {person.phone ? (
          <Pressable onPress={() => Linking.openURL(`tel:${person.phone}`)} style={st.call} accessibilityLabel={`Call ${name}`}>
            <Ionicons name="call" size={13} color={colors.forest800} />
            <Text style={st.callText}>{displayPhone(person.phone)}</Text>
          </Pressable>
        ) : null}
      </View>
      {person.location_url ? (
        <Pressable
          onPress={() => Linking.openURL(person.location_url!)}
          style={({ pressed }) => [st.mapPin, pressed && { opacity: 0.8 }]}
          hitSlop={6}
          accessibilityRole="link"
          accessibilityLabel={`${name}'s home in Google Maps`}>
          <Ionicons name="location" size={22} color={colors.cream50} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Add a territory, or (with `territory`) rename it, change its pin codes or delete it. */
function TerritoryForm({
  territory,
  nextSort = 0,
  onSaved,
  onCancel,
}: {
  territory?: Territory;
  nextSort?: number;
  onSaved: () => Promise<void>;
  onCancel?: () => void;
}) {
  const [show, setShow] = useState(!!territory);
  const [name, setName] = useState(territory?.name ?? '');
  const [pins, setPins] = useState(territory?.pincodes.join(', ') ?? '');
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);

  async function save() {
    setMsg(null);
    const pincodes = parsePincodes(pins);
    if (!name.trim()) return setMsg({ tone: 'error', text: 'Give the territory a name.' });
    if (!pincodes) return setMsg({ tone: 'error', text: 'Pin codes are 3 to 6 digits each, e.g. 562160, or 560 for all of Bangalore.' });
    setBusy(true);
    const row = { name: name.trim(), pincodes };
    const { error } = territory
      ? await supabase.from('territories').update(row).eq('id', territory.id)
      : await supabase.from('territories').insert({ ...row, sort_order: nextSort });
    if (error) {
      setBusy(false);
      return setMsg({ tone: 'error', text: friendlyError(error.message) });
    }
    await onSaved(); // the list (and this card) is redrawn with the saved values
    setBusy(false);
    if (territory) onCancel?.();
    else {
      setName('');
      setPins('');
      setShow(false);
      setMsg({ tone: 'success', text: `${row.name} added.` });
    }
  }

  async function remove() {
    if (!territory) return;
    if (!confirmDelete) return setConfirmDelete(true);
    setBusy(true);
    const { error } = await supabase.from('territories').delete().eq('id', territory.id);
    if (error) {
      setBusy(false);
      setConfirmDelete(false);
      return setMsg({ tone: 'error', text: friendlyError(error.message) });
    }
    await onSaved();
  }

  if (!show) {
    return (
      <View style={{ gap: 8 }}>
        {msg ? <Notice tone={msg.tone} text={msg.text} /> : null}
        <Pressable onPress={() => setShow(true)} style={st.addLink} accessibilityRole="button">
          <Ionicons name="add-circle-outline" size={18} color={colors.forest700} />
          <Text style={st.link}>Add a territory</Text>
        </Pressable>
      </View>
    );
  }
  return (
    <View style={st.form}>
      {territory ? null : <Text style={st.terrName}>New territory</Text>}
      <Field label="Name" value={name} onChangeText={setName} placeholder="e.g. Kanakapura" maxLength={40} />
      <Field
        label="Pin codes"
        value={pins}
        onChangeText={setPins}
        placeholder="e.g. 562117, 562119"
        keyboardType="numbers-and-punctuation"
        hint="Separate them with commas. A short code covers every pin code that starts with it: 560 is all of Bangalore."
      />
      {confirmDelete ? (
        <Notice text={`Tap Delete again to delete ${territory?.name}. Its people move to "Not in a territory"; their accounts stay.`} />
      ) : null}
      {msg ? <Notice tone={msg.tone} text={msg.text} /> : null}
      <View style={st.formButtons}>
        <Button title={busy ? 'Saving…' : territory ? 'Save' : 'Add territory'} onPress={save} loading={busy} style={st.formBtn} />
        {territory ? <Button title="Delete" variant="danger" onPress={remove} disabled={busy} style={st.formBtn} /> : null}
        <Button
          title="Cancel"
          variant="ghost"
          disabled={busy}
          style={st.formBtn}
          onPress={() => {
            setConfirmDelete(false);
            setMsg(null);
            if (onCancel) onCancel();
            else setShow(false);
          }}
        />
      </View>
    </View>
  );
}

/* ── Create account ───────────────────────────────────── */

function CreateAccount({ territories, onCreated }: { territories: Territory[]; onCreated: () => Promise<void> }) {
  const { profile } = useAuth();
  const { products, loading } = useProducts();
  const { categories } = useCategories();
  const { zones } = useZones();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState(PIN_START);
  const [qty, setQty] = useState<Record<number, number>>({});
  const [zone, setZone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);

  const pincode = cleanPincode(pin);
  const territory = territoryOf(pincode, territories);
  // What's in the shop, by category (in the shop's order), small: one line each.
  const forSale = products.filter((p) => p.shown);
  const order = new Map(categories.map((c, i) => [c.name, i]));
  const sections = [...new Set(forSale.map((p) => p.category))]
    .sort((a, b) => (order.get(a) ?? 99) - (order.get(b) ?? 99))
    .map((c) => ({ category: c, items: forSale.filter((p) => p.category === c) }));
  const chosen = forSale.filter((p) => (qty[p.id] ?? 0) > 0);
  // The delivery area: picked by hand, else the one named like their territory (Channapatna…).
  const area = zone ?? zones.find((z) => z.name.toLowerCase() === territory?.name.toLowerCase())?.name ?? null;

  // As in the shop: one step at a time, from the product's minimum (1 kg of papaya) (lib/quantity.ts).
  const step = (p: Product, dir: 1 | -1) => {
    setMsg(null);
    setQty((q) => ({ ...q, [p.id]: (dir > 0 ? moreQty : lessQty)(p, q[p.id] ?? 0) }));
  };

  async function create() {
    if (busy) return;
    setMsg(null);
    const ten = tenDigitPhone(phone);
    if (!name.trim()) return setMsg({ tone: 'error', text: 'Enter their name.' });
    if (!ten) return setMsg({ tone: 'error', text: 'Enter their 10-digit mobile number.' });
    if (!pincode) return setMsg({ tone: 'error', text: 'Enter their 6-digit pin code. It starts with 56.' });
    if (chosen.length && !area) return setMsg({ tone: 'error', text: 'Choose the delivery area for their order.' });
    setBusy(true);
    const who = `${name.trim()} (${displayPhone(ten)})`;
    try {
      const r = await createCustomer({
        phone: ten,
        name: name.trim(),
        pincode,
        items: chosen.map((p) => ({ product_id: p.id, name: p.name, qty: qty[p.id], unit: p.unit })),
        zone: chosen.length ? area : null,
        orderPincode: profile?.pincode !== undefined,
      });
      setName('');
      setPhone('');
      setPin(PIN_START);
      setQty({});
      setZone(null);
      setMsg({
        tone: 'success',
        text:
          `${who} has an account now. ` +
          (r.orderId === null
            ? 'They sign in with their number alone, and can add their address in the app.'
            : r.accepted
              ? `Order #${r.orderId} is placed and accepted: it’s in Orders.`
              : `Order #${r.orderId} is placed: accept it in Orders.`),
      });
      onCreated();
    } catch (e) {
      setMsg({ tone: 'error', text: friendlyError((e as Error)?.message) });
    }
    setBusy(false);
  }

  return (
    <View style={st.card}>
      <Text style={st.cardTitle}>Create an account</Text>
      <Text style={st.muted}>
        For someone you meet in person. It’s a real account: they sign in later with this number alone and can add their address
        themselves.
      </Text>
      <Field label="Name" value={name} onChangeText={setName} placeholder="Their name" autoComplete="off" />
      <Field label="Mobile number" value={phone} onChangeText={setPhone} placeholder="10-digit number" keyboardType="phone-pad" maxLength={16} />
      <Field
        label="Pin code"
        value={pin}
        onChangeText={setPin}
        placeholder="6 digits, e.g. 562160"
        keyboardType="number-pad"
        maxLength={8}
        hint={pincode ? (territory ? `In ${territory.name}` : 'Not in any territory yet') : undefined}
      />

      <Text style={st.subhead}>What do they want? (optional)</Text>
      {loading ? <Loading inline label="Loading products…" /> : null}
      {sections.map((s) => (
        <View key={s.category} style={{ gap: 2 }}>
          <Text style={st.catLabel}>{s.category}</Text>
          {s.items.map((p) => {
            const q = qty[p.id] ?? 0;
            return (
              <View key={p.id} style={[st.mini, q > 0 && st.miniOn]} testID="mini-product">
                <Text style={st.miniName} numberOfLines={1}>
                  {p.emoji ?? '🌱'} {p.name}
                  <Text style={st.miniPrice}>
                    {'  '}
                    {money(p.price)} {perUnit(p.unit)}
                  </Text>
                </Text>
                {!p.available ? (
                  <Text style={st.miniOut}>Out</Text>
                ) : (
                  <View style={st.miniStep}>
                    {q > 0 ? (
                      <>
                        <Pressable onPress={() => step(p, -1)} hitSlop={6} style={st.miniBtn} accessibilityLabel={`Less ${p.name}`}>
                          <Ionicons name="remove" size={16} color={colors.forest800} />
                        </Pressable>
                        <Text style={st.miniQty}>{qtyLabel(q, p.unit)}</Text>
                      </>
                    ) : null}
                    <Pressable onPress={() => step(p, 1)} hitSlop={6} style={[st.miniBtn, q === 0 && st.miniAdd]} accessibilityLabel={`More ${p.name}`}>
                      <Ionicons name="add" size={16} color={q === 0 ? colors.cream50 : colors.forest800} />
                    </Pressable>
                  </View>
                )}
              </View>
            );
          })}
        </View>
      ))}

      {chosen.length ? (
        <>
          <Text style={st.subhead}>Delivery area</Text>
          <View style={st.chips}>
            {zones.map((z) => (
              <Chip
                key={z.id}
                label={`${z.name} · ${feeLabel(z.fee)}`}
                active={area === z.name}
                onPress={() => {
                  setZone(z.name);
                  setMsg(null); // e.g. "Choose the delivery area…" is answered now
                }}
              />
            ))}
          </View>
          <Text style={st.muted}>
            {chosen.length} {chosen.length === 1 ? 'item' : 'items'}, usual delivery. The order is accepted straight away and shows in
            Orders.
          </Text>
        </>
      ) : null}

      {msg ? <Notice tone={msg.tone} text={msg.text} /> : null}
      <Button
        title={busy ? 'Creating…' : chosen.length ? 'Create account and order' : 'Create account'}
        variant="sun"
        icon="person-add"
        onPress={create}
        loading={busy}
      />
    </View>
  );
}

const st = themed(() => ({
  list: { paddingHorizontal: 20, paddingBottom: 32, gap: 12, flexGrow: 1, maxWidth: 760, width: '100%', alignSelf: 'center' },
  muted: { fontFamily: fonts.body, fontSize: 13, color: colors.inkSoft, lineHeight: 18 },
  link: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.forest700 },
  subhead: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.forest900, marginTop: 4 },
  panes: { flexDirection: 'row', gap: 10 },
  pane: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.forest800,
    backgroundColor: colors.cream50,
  },
  paneOn: { backgroundColor: colors.forest800 },
  paneText: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.forest800 },
  terr: { backgroundColor: colors.cream50, borderRadius: radius.md, borderWidth: 1, borderColor: colors.cream200, overflow: 'hidden' },
  terrMuted: { borderStyle: 'dashed', borderColor: colors.cream300 },
  terrHead: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 },
  terrIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.forest700 },
  terrName: { fontFamily: fonts.displayBold, fontSize: 16, color: colors.forest900 },
  terrBody: { gap: 10, paddingHorizontal: 12, paddingBottom: 12, borderTopWidth: 1, borderTopColor: colors.cream200, paddingTop: 10 },
  count: { minWidth: 30, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: colors.sage100, alignItems: 'center' },
  countText: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.forest800 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: colors.cream200 },
  personName: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.forest900 },
  adminTag: { fontFamily: fonts.bodyBold, fontSize: 11, letterSpacing: 1, color: colors.soil500 },
  call: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: colors.sage100, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  callText: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.forest800 },
  mapPin: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.forest700 },
  addLink: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: 4 },
  form: { gap: 12, padding: 12, borderRadius: radius.md, backgroundColor: colors.cream100, borderWidth: 1, borderColor: colors.cream200 },
  // Save, Delete and Cancel all the same size (owner's report, 2026-12-08: Save was stretched long,
  // the others shrink-wrapped): each a third of the row, any width, shrinking to fit a phone before
  // wrapping (minWidth), so it scales the same way on a phone or a laptop.
  formButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  formBtn: { flex: 1, minWidth: 96 },
  card: { gap: 12, padding: 16, backgroundColor: colors.cream50, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.cream200 },
  cardTitle: { fontFamily: fonts.displayBold, fontSize: 18, color: colors.forest900 },
  catLabel: { fontFamily: fonts.bodyBold, fontSize: 11, letterSpacing: 1.2, textTransform: 'uppercase', color: colors.forest600, marginTop: 4 },
  mini: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 5, paddingHorizontal: 8, borderRadius: radius.sm },
  miniOn: { backgroundColor: colors.sage100 },
  miniName: { flex: 1, minWidth: 0, fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink },
  miniPrice: { fontFamily: fonts.body, fontSize: 12, color: colors.inkSoft },
  miniOut: { fontFamily: fonts.bodyBold, fontSize: 12, color: colors.soil500, paddingHorizontal: 6 },
  miniStep: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  miniBtn: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: colors.forest800 },
  miniAdd: { backgroundColor: colors.forest800 },
  miniQty: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.forest800, minWidth: 52, textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
}));
