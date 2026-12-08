// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// Farm → Products → Add a product / tap a product. Admins only (the database enforces it too).
// /edit-product adds a new one; /edit-product?id=3 edits product 3.
// Kind (solo, group, leaf) shows once the database has it (Bharath's request, 2026-12-08). Everything
// but greens is sold by weight, never by the piece (owner's rule, 2026-12-08): for Solo and Group,
// "Sold by" offers kg and g only; greens (Leaf) can be sold any way (lib/types.ts → unitsFor). A new
// product put in Greens starts as Leaf, by the bunch, until Kind is tapped.

import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Switch, Text, View } from 'react-native';

import { BackBar, Button, Chip, Empty, Field, Loading, Notice, Screen } from '@/components/ui';
import { friendlyError, KIND_LABEL, num, perUnit, qtyLabel } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { KINDS, POINT_COUNT, POINT_MAX, PRODUCT_FIELDS, UNIT_STEP, unitsFor, WEIGHT_UNITS, type Kind, type Product, type Unit } from '@/lib/types';
import { toProduct, useCategories } from '@/lib/useProducts';
import { useAuth } from '@/providers/auth';
import { colors, fonts, themed } from '@/theme';

type Form = {
  name: string;
  category: string;
  unit: Unit;
  price: string;
  minQty: string;
  emoji: string;
  note: string;
  /** the ⓘ info: always POINT_COUNT points */
  points: string[];
  available: boolean;
  shown: boolean;
  kind: Kind;
};

const blank: Form = {
  name: '',
  category: '',
  unit: 'kg',
  price: '',
  minQty: '',
  emoji: '',
  note: '',
  points: Array(POINT_COUNT).fill(''),
  available: true,
  shown: true,
  kind: 'group',
};

const toForm = (p: Product): Form => ({
  name: p.name,
  category: p.category,
  unit: p.unit,
  price: String(p.price),
  minQty: p.min_qty != null ? num(Number(p.min_qty)) : '',
  emoji: p.emoji ?? '',
  note: p.note ?? '',
  points: [...p.points],
  available: p.available,
  shown: p.shown,
  kind: p.kind ?? 'group',
});

const KIND_HINT: Record<Kind, string> = {
  solo: 'One big piece at a time, like papaya or coconut. Sold by weight, and weighed at harvest.',
  group: 'Many at a time, like bananas, onions or mushrooms. Sold by weight, and weighed at harvest.',
  leaf: 'Greens, like curry leaves: by the bunch. Never weighed: customers pay exactly the price.',
};

/** Whole steps of the unit: 1, 1.25 kg; 2 bunches (never 1.1 kg or half a bunch). */
const inSteps = (qty: number, unit: Unit) => Math.abs(qty / UNIT_STEP[unit] - Math.round(qty / UNIT_STEP[unit])) < 1e-9;

/** Examples under each empty point box */
const POINT_HINTS = ['What it is, e.g. Naati (country) onions, small and strong', 'How it’s grown, e.g. No chemical sprays or fertilisers', 'A tip, e.g. Store in a dry, airy basket'];

export default function EditProduct() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { profile, isAdmin } = useAuth();
  const { categories, loading: categoriesLoading } = useCategories();
  const editing = !!id;

  const [form, setForm] = useState<Form>(blank);
  const [loading, setLoading] = useState(editing);
  const [notFound, setNotFound] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Whether the database has kind yet (2026-12-08): read off a product.
  const [hasKinds, setHasKinds] = useState(false);
  // For a new product: where it goes in the list (the end). Looked up while the form is being
  // filled in, so saving takes one trip to the server instead of two.
  const nextSort = useRef<PromiseLike<number> | null>(null);

  useEffect(() => {
    if (!id) {
      nextSort.current = supabase
        .from('products')
        .select('*')
        .order('sort_order', { ascending: false })
        .limit(1)
        .maybeSingle()
        .then(({ data }) => {
          setHasKinds(!!data && 'kind' in data);
          return (data?.sort_order ?? 0) + 10;
        });
      return;
    }
    supabase
      .from('products')
      .select(PRODUCT_FIELDS)
      .eq('id', Number(id))
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) setError(friendlyError(error.message));
        else if (!data) setNotFound(true);
        else {
          setForm(toForm(toProduct(data as Product)));
          setHasKinds('kind' in data);
        }
        setLoading(false);
      });
  }, [id]);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }));
  // A new product goes in the first category until one is picked.
  const category = form.category || categories[0]?.name || '';
  const close = () => (router.canGoBack() ? router.back() : router.replace('/admin'));
  // How it can be sold: by weight unless it's greens (once the database has kinds).
  const units = unitsFor(hasKinds ? form.kind : undefined);
  const byWeight = WEIGHT_UNITS.includes(form.unit);
  const step = qtyLabel(UNIT_STEP[form.unit], form.unit);
  // Solo or group: by weight. Picked while it's sold by the bunch (or the piece…): by the kg instead.
  const kindTapped = useRef(false);
  const pickKind = (kind: Kind) => {
    kindTapped.current = true;
    setForm((f) => ({ ...f, kind, unit: unitsFor(kind).includes(f.unit) ? f.unit : 'kg' }));
  };
  // A new product's kind follows its category until Kind is tapped: Greens → Leaf, by the bunch (never
  // weighed); anything else → Group, by weight. So a new green isn't weighed by mistake.
  const pickCategory = (name: string) =>
    setForm((f) => {
      if (editing || !hasKinds || kindTapped.current) return { ...f, category: name };
      const kind: Kind = name.trim().toLowerCase() === 'greens' ? 'leaf' : 'group';
      return { ...f, category: name, kind, unit: kind === 'leaf' ? 'bunch' : unitsFor(kind).includes(f.unit) ? f.unit : 'kg' };
    });

  async function save() {
    setError(null);
    const name = form.name.trim();
    const price = Number(form.price);
    if (!name) return setError('Enter the product’s name.');
    if (!category) return setError('Choose a category. Add one in Farm → Categories first if there are none.');
    // Everything but greens is sold by weight (the database checks too: products_sold_by_weight).
    if (!units.includes(form.unit)) return setError('Everything but greens is sold by weight: choose kg (or g) under "Sold by".');
    if (!form.price.trim() || !Number.isFinite(price) || price < 0) return setError('Enter the price in ₹, e.g. 40 or 42.50.');
    const points = form.points.map((p) => p.trim().replace(/\s+/g, ' '));
    const missing = points.findIndex((p) => !p);
    if (missing >= 0) return setError(`Write all three points for the ⓘ info: point ${missing + 1} is empty.`);

    // In whole steps, so the first Add is an amount an order can have (the database checks too).
    const minQtyStr = form.minQty.trim();
    const minQty = minQtyStr ? Number(minQtyStr) : null;
    if (minQty !== null && (!Number.isFinite(minQty) || minQty <= 0 || !inSteps(minQty, form.unit)))
      return setError(
        form.unit === 'kg'
          ? 'Enter the minimum order in kg, in steps of 250 g: e.g. 1, 1.25 or 1.5. Leave it empty for no minimum.'
          : `Enter the minimum order in steps of ${step}, or leave it empty for no minimum.`,
      );

    const row = {
      name,
      category,
      unit: form.unit,
      price,
      // Fixed by the unit (UNIT_STEP); stored so the table says what the app does.
      step: UNIT_STEP[form.unit],
      emoji: form.emoji.trim() || null,
      note: form.note.trim() || null,
      points,
      available: form.available,
      shown: form.shown,
      min_qty: minQty,
      // Only once the database has it.
      ...(hasKinds ? { kind: form.kind } : {}),
    };

    setSaving(true);
    setConfirmDelete(false);
    const result = editing
      ? await supabase.from('products').update(row).eq('id', Number(id))
      : // New products go at the end of the list.
        await supabase.from('products').insert({ ...row, sort_order: await (nextSort.current ?? Promise.resolve(10)) });
    if (result.error) {
      setSaving(false);
      return setError(friendlyError(result.error.message));
    }
    close(); // the spinner stays until the screen closes
  }

  async function remove() {
    if (!confirmDelete) return setConfirmDelete(true);
    setSaving(true);
    const { error } = await supabase.from('products').delete().eq('id', Number(id));
    if (error) {
      setSaving(false);
      setConfirmDelete(false);
      return setError(friendlyError(error.message));
    }
    close();
  }

  if (!profile) {
    return (
      <Screen>
        <Loading label="Loading…" />
      </Screen>
    );
  }

  if (!isAdmin) {
    return (
      <Screen>
        <Empty icon="lock-closed-outline" title="Farm only" text="Only the farm’s admins can edit products." />
      </Screen>
    );
  }

  return (
    <Screen edges={['top', 'bottom']}>
      <BackBar title={editing ? 'Edit product' : 'Add a product'} fallback="/admin" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        {loading ? (
          <Loading label="Loading product…" />
        ) : notFound ? (
          <Empty icon="leaf-outline" title="Not found" text="This product may have been deleted." />
        ) : (
          <ScrollView contentContainerStyle={st.wrap} keyboardShouldPersistTaps="handled">
            <View style={st.inline}>
              <View style={{ width: 86 }}>
                <Field label="Emoji" value={form.emoji} onChangeText={(v) => set('emoji', v)} placeholder="🥕" maxLength={8} />
              </View>
              <View style={{ flex: 1 }}>
                <Field label="Name" value={form.name} onChangeText={(v) => set('name', v)} placeholder="e.g. Tomato" />
              </View>
            </View>

            <View style={{ gap: 8 }}>
              <Text style={st.label}>Category</Text>
              {categoriesLoading ? (
                <Loading inline label="Loading categories…" />
              ) : (
                <View style={st.chips}>
                  {categories.map((c) => (
                    <Chip key={c.id} label={`${c.emoji ?? ''} ${c.name}`.trim()} active={c.name === category} onPress={() => pickCategory(c.name)} />
                  ))}
                </View>
              )}
            </View>

            {/* Kind first: it decides how it can be sold */}
            {hasKinds ? (
              <View style={{ gap: 8 }}>
                <Text style={st.label}>Kind</Text>
                <View style={st.chips}>
                  {KINDS.map((k) => (
                    <Chip key={k} label={KIND_LABEL[k]} active={k === form.kind} onPress={() => pickKind(k)} />
                  ))}
                </View>
                <Text style={st.muted}>{KIND_HINT[form.kind]}</Text>
              </View>
            ) : null}

            <View style={{ gap: 8 }}>
              <Text style={st.label}>Sold by</Text>
              <View style={st.chips}>
                {units.map((u) => (
                  <Chip key={u} label={u} active={u === form.unit} onPress={() => set('unit', u)} />
                ))}
              </View>
              <Text style={st.muted}>
                {units.includes(form.unit)
                  ? `Customers add ${step} at a time${byWeight && form.kind !== 'leaf' && hasKinds ? ', and you type what it weighed at harvest' : ''}.`
                  : 'Everything but greens is sold by weight now: choose kg.'}
              </Text>
            </View>

            <Field
              label={`Price (₹ ${perUnit(form.unit)})`}
              value={form.price}
              onChangeText={(v) => set('price', v)}
              keyboardType="decimal-pad"
              placeholder="e.g. 40"
            />

            <Field
              label={`Minimum order (${form.unit})`}
              value={form.minQty}
              onChangeText={(v) => set('minQty', v)}
              keyboardType="decimal-pad"
              placeholder={form.unit === 'kg' ? 'e.g. 1' : form.unit === 'g' ? 'e.g. 1000' : 'e.g. 2'}
              hint={`The first Add puts this much in the cart, and customers can’t order less${form.unit === 'kg' ? ' (papaya: 1)' : ''}. Leave it empty to start at ${step}.`}
            />

            <Field label="Short note (under the name)" value={form.note} onChangeText={(v) => set('note', v)} placeholder="e.g. Naturally ripened" maxLength={60} />

            {/* The ⓘ info: exactly three short bullet points, all required (owner's rule, 2026-12-06) */}
            <View style={{ gap: 10 }}>
              <View style={{ gap: 2 }}>
                <Text style={st.label}>About it: three points (behind the ⓘ button)</Text>
                <Text style={st.muted}>Customers see these as three bullet points. All three are needed; keep each short.</Text>
              </View>
              {form.points.map((point, i) => (
                <Field
                  key={i}
                  label={`Point ${i + 1}`}
                  value={point}
                  onChangeText={(v) => set('points', form.points.map((p, j) => (j === i ? v.replace(/\n/g, ' ') : p)))}
                  placeholder={POINT_HINTS[i]}
                  maxLength={POINT_MAX}
                  hint={point.length > POINT_MAX - 30 ? `${POINT_MAX - point.length} characters left` : undefined}
                />
              ))}
            </View>

            <View style={st.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={st.label}>In stock</Text>
                <Text style={st.muted}>When off, customers see "Out of stock" and can’t add it.</Text>
              </View>
              <Switch
                value={form.available}
                onValueChange={(v) => set('available', v)}
                trackColor={{ true: colors.sage500, false: colors.cream300 }}
                thumbColor={form.available ? colors.forest800 : colors.cream50}
                accessibilityLabel="In stock"
              />
            </View>

            <View style={st.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={st.label}>Show in the shop</Text>
                <Text style={st.muted}>When off, it’s hidden from customers and the website, e.g. out of season for months. Turn it on again when it’s back.</Text>
              </View>
              <Switch
                value={form.shown}
                onValueChange={(v) => set('shown', v)}
                trackColor={{ true: colors.sage500, false: colors.cream300 }}
                thumbColor={form.shown ? colors.forest800 : colors.cream50}
                accessibilityLabel="Show in the shop"
              />
            </View>

            {error ? <Notice text={error} /> : null}
            {confirmDelete ? <Notice text={`Tap Delete again to remove ${form.name || 'this product'} for good. Past orders keep it.`} /> : null}
            <Button
              title={saving && !confirmDelete ? (editing ? 'Saving…' : 'Adding…') : editing ? 'Save changes' : 'Add product'}
              variant="sun"
              icon="checkmark-circle"
              onPress={save}
              loading={saving && !confirmDelete}
              disabled={saving || categoriesLoading}
            />
            {editing ? (
              <Button
                title={saving && confirmDelete ? 'Deleting…' : 'Delete product'}
                variant="danger"
                icon="trash-outline"
                onPress={remove}
                loading={saving && confirmDelete}
                disabled={saving}
              />
            ) : null}
          </ScrollView>
        )}
      </KeyboardAvoidingView>
    </Screen>
  );
}

const st = themed(() => ({
  wrap: { padding: 20, gap: 16, paddingBottom: 40, maxWidth: 560, width: '100%', alignSelf: 'center' },
  inline: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  label: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.forest800 },
  muted: { fontFamily: fonts.body, fontSize: 12, color: colors.inkSoft },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
}));
