// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// Press-and-hold-then-drag reordering, alongside the existing up/down arrows (owner's request,
// 2026-12-11: the arrows are fine for a handful of items, but "if we have hundreds of products we
// can't click up arrow 10 different times" — press, hold, then drag it where it should go).
// Plain PanResponder + React Native's own Animated (no gesture/reanimated library: this project
// hasn't taken that on yet — see the Account QR's own note on the same choice). A row's height is
// measured once and used to turn how far the finger has moved into how many rows to move past; the
// list reorders itself live as the dragged row crosses each neighbour, and the drop is committed
// (and only then saved) on release.

import { useEffect, useRef, useState } from 'react';
import { Animated, PanResponder, type GestureResponderEvent, type PanResponderGestureState } from 'react-native';

const HOLD_MS = 280; // how long to hold still before a drag "arms" (short of this, it's just a tap/scroll attempt)
const CANCEL_PX = 6; // moving more than this before armed cancels the hold

export function useDragReorder<T>(items: T[], keyOf: (item: T) => string | number, onReorder: (ordered: T[]) => void) {
  const [order, setOrderState] = useState(items);
  const orderRef = useRef(items);
  const draggingKey = useRef<string | number | null>(null);
  const [activeKey, setActiveKey] = useState<string | number | null>(null);
  const rowHeight = useRef(64);
  const translateYs = useRef(new Map<string | number, Animated.Value>()).current;
  const responders = useRef(new Map<string | number, ReturnType<typeof PanResponder.create>>()).current;

  // Follow the real list whenever nothing is being dragged (a save, a refresh, a filter…).
  useEffect(() => {
    if (draggingKey.current === null) {
      orderRef.current = items;
      setOrderState(items);
    }
  }, [items]);

  function setOrder(next: T[]) {
    orderRef.current = next;
    setOrderState(next);
  }

  function translateYOf(k: string | number) {
    let v = translateYs.get(k);
    if (!v) {
      v = new Animated.Value(0);
      translateYs.set(k, v);
    }
    return v;
  }

  function end(k: string | number, commit: boolean) {
    draggingKey.current = null;
    setActiveKey(null);
    translateYOf(k).setValue(0);
    if (commit) onReorder(orderRef.current);
  }

  function handlers(item: T) {
    const k = keyOf(item);
    let responder = responders.get(k);
    if (!responder) {
      const startIndex = { current: 0 };
      const shift = { current: 0 };
      const armed = { current: false };
      let timer: ReturnType<typeof setTimeout> | null = null;

      responder = PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderGrant: () => {
          draggingKey.current = k;
          startIndex.current = orderRef.current.findIndex((it) => keyOf(it) === k);
          shift.current = 0;
          armed.current = false;
          if (timer) clearTimeout(timer);
          timer = setTimeout(() => {
            if (draggingKey.current === k) {
              armed.current = true;
              setActiveKey(k);
            }
          }, HOLD_MS);
        },
        onPanResponderMove: (_e: GestureResponderEvent, g: PanResponderGestureState) => {
          if (draggingKey.current !== k) return;
          if (!armed.current) {
            // Moved before the hold finished: this was a scroll or a tap, not a drag.
            if (Math.abs(g.dy) > CANCEL_PX || Math.abs(g.dx) > CANCEL_PX) {
              if (timer) clearTimeout(timer);
              draggingKey.current = null;
            }
            return;
          }
          const h = rowHeight.current || 64;
          const wantShift = Math.round(g.dy / h);
          if (wantShift !== shift.current) {
            const from = startIndex.current + shift.current;
            const to = Math.max(0, Math.min(orderRef.current.length - 1, startIndex.current + wantShift));
            if (to !== from) {
              const next = [...orderRef.current];
              const [moved] = next.splice(from, 1);
              next.splice(to, 0, moved);
              setOrder(next);
            }
            shift.current = to - startIndex.current;
          }
          translateYOf(k).setValue(g.dy - shift.current * h);
        },
        onPanResponderRelease: () => {
          if (timer) clearTimeout(timer);
          end(k, armed.current);
        },
        onPanResponderTerminate: () => {
          if (timer) clearTimeout(timer);
          end(k, false);
        },
      });
      responders.set(k, responder);
    }
    return { panHandlers: responder.panHandlers, isActive: activeKey === k, translateY: translateYOf(k) };
  }

  function measureRowHeight(h: number) {
    if (h > 0) rowHeight.current = h;
  }

  return { order, handlers, measureRowHeight, dragging: activeKey !== null };
}
