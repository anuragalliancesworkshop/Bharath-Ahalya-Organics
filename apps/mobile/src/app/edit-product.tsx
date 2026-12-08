// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// Farm → Products → Add a product / tap a product. Admins only (the database enforces it too).
// /edit-product adds a new one; /edit-product?id=3 edits product 3.
// Kind (solo, group, leaf) and the weight of one piece (to price a piece by the kilo) show once the
// database has them (Bharath's request, 2026-12-08; lib/pricing.ts).

import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Switch, Text, View } from 'react-native';

import { BackBar, Button, Chip, Empty, Field, Loading, Notice, Screen } from '@/components/ui';
import { friendlyError, KIND_LABEL, money, perUnit, qtyLabel } from '@/lib/format';
import { pieceWeightLabel } from '@/lib/pricing';
import { supabase } from '@/lib/supabase';
import { KINDS, POINT_COUNT, POINT_MAX, PRODUCT_FIELDS, UNIT_STEP, UNITS, type Kind, type Product, type Unit } from '@/lib/types';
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
  /** the weight of one piece in grams, from and to: both or neither */
  pieceMin: string;
  pieceMax: string;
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
  pieceMin: '',
  pieceMax: '',
};

const toForm = (p: Product): Form => ({
  name: p.name,
  category: p.category,
  unit: p.unit,
  price: String(p.price),
  minQty: p.min_qty != null ? String(p.min_qty) : '',
  emoji: p.emoji ?? '',
  note: p.note ?? '',
  points: [...p.points],
  available: p.available,
  shown: p.shown,
  kind: p.kind ?? 'group',
  pieceMin: p.piece_min_g != null ? String(p.piece_min_g) : '',
  pieceMax: p.piece_max_g != null ? String(p.piece_max_g) : '',
});

const KIND_HINT: Record<Kind, string> = {
  solo: 'One big piece at a time, like papaya or coconut. Weighed at harvest when it’s priced by the kilo.',
  group: 'Many at a time, like bananas, onions or mushrooms. Weighed at harvest when it’s sold by weight.',
  leaf: 'Greens, like curry leaves. Never weighed: customers pay exactly the price.',
};

/** "700" → 700; blank → null; anything else → NaN (refused on save). */
const grams = (v: string) => (v.trim() ? (/^\d+$/.test(v.trim()) ? Number(v.trim()) : NaN) : null);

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
  // Whether the database has kind and the weight of one piece yet (2026-12-08): read off a product.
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
  // A piece can be priced by the kilo (not greens): then it needs the weight of one piece.
  const canWeighPiece = hasKinds && form.unit === 'piece' && form.kind !== 'leaf';
  const pieceMin = grams(form.pieceMin);
  const pieceMax = grams(form.pieceMax);
  const byKilo = canWeighPiece && pieceMin !== null && pieceMax !== null;

  async function save() {
    setError(null);
    const name = form.name.trim();
    const price = Number(form.price);
    if (!name) return setError('Enter the product’s name.');
    if (!category) return setError('Choose a category. Add one in Farm → Categories first if there are none.');
    if (!form.price.trim() || !Number.isFinite(price) || price < 0) return setError('Enter the price in ₹, e.g. 40 or 42.50.');
    const points = form.points.map((p) => p.trim().replace(/\s+/g, ' '));
    const missing = points.findIndex((p) => !p);
    if (missing >= 0) return setError(`Write all three points for the ⓘ info: point ${missing + 1} is empty.`);

    const minQtyStr = form.minQty.trim();
    const minQty = minQtyStr ? Number(minQtyStr) : null;
    if (minQty !== null && (!Number.isFinite(minQty) || minQty <= 0)) return setError('Minimum order must be a positive number, e.g. 1 or 0.5.');

    // The weight of one piece: both or neither, whole grams, from no more than to (the database checks too).
    if (canWeighPiece && (pieceMin !== null || pieceMax !== null)) {
      const okWeights =
        pieceMin !== null && pieceMax !== null && pieceMin >= 1 && pieceMax <= 20000 && pieceMin <= pieceMax;
      if (!okWeights) return setError('Enter the weight of one piece in grams, from and to (e.g. 700 and 900), or leave both empty to price it each.');
    }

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
      // Only once the database has them; the weight of one piece only for a piece that isn't greens.
      ...(hasKinds
        ? { kind: form.kind, piece_min_g: byKilo ? pieceMin : null, piece_max_g: byKilo ? pieceMax : null }
        : {}),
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
                    <Chip key={c.id} label={`${c.emoji ?? ''} ${c.name}`.trim()} active={c.name === category} onPress={() => set('category', c.name)} />
                  ))}
                </View>
              )}
            </View>

            <View style={{ gap: 8 }}>
              <Text style={st.label}>Sold by</Text>
              <View style={st.chips}>
                {UNITS.map((u) => (
                  <Chip key={u} label={u} active={u === form.unit} onPress={() => set('unit', u)} />
                ))}
              </View>
              <Text style={st.muted}>Customers add {qtyLabel(UNIT_STEP[form.unit], form.unit)} at a time.</Text>
            </View>

            {hasKinds ? (
              <View style={{ gap: 8 }}>
                <Text style={st.label}>Kind</Text>
                <View style={st.chips}>
                  {KINDS.map((k) => (
                    <Chip key={k} label={KIND_LABEL[k]} active={k === form.kind} onPress={() => set('kind', k)} />
                  ))}
                </View>
                <Text style={st.muted}>{KIND_HINT[form.kind]}</Text>
              </View>
            ) : null}

            {canWeighPiece ? (
              <View style={{ gap: 8 }} testID="piece-weight">
                <Text style={st.label}>Weight of one piece, to price it by the kilo</Text>
                <View style={st.inline}>
                  <View style={{ flex: 1 }}>
                    <Field label="From (grams)" value={form.pieceMin} onChangeText={(v) => set('pieceMin', v)} keyboardType="number-pad" placeholder="e.g. 700" maxLength={5} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Field label="To (grams)" value={form.pieceMax} onChangeText={(v) => set('pieceMax', v)} keyboardType="number-pad" placeholder="e.g. 900" maxLength={5} />
                  </View>
                </View>
                <Text style={st.muted}>
                  {byKilo && pieceMin! <= pieceMax!
                    ? `Customers pick pieces and see "${form.price.trim() ? money(Number(form.price) || 0) : '₹…'} per kg · ${pieceWeightLabel(pieceMin!, pieceMax!)}". At harvest you type what they weighed, in kg, and the bill uses that.`
                    : 'Fill in both to price it by the kilo: customers still pick pieces, and you type what they weighed at harvest. Leave both empty to price it each.'}
                </Text>
              </View>
            ) : null}

            <Field
              label={`Price (₹ ${byKilo ? 'per kg' : perUnit(form.unit)})`}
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
              placeholder="e.g. 1"
              hint="Customers cannot order less than this. Leave blank for no minimum."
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
