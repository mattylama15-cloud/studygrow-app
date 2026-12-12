import React, { createContext, useContext, useEffect } from 'react';
import { ScrollView, ScrollViewProps, View } from 'react-native';

/**
 * Přejíždění prstem — pomocníci pro obrazovky.
 * Samotné gesto je v Navigator.tsx.
 */

export type SwipeGuard = {
  /** true = přejetím se odsud nedá odejít (něco je rozepsané / běží nahrávání). */
  blocked?: boolean;
  /** Když uživatel zkusí přejet přes `blocked` (např. otevře dotaz „Zahodit?“). */
  onAttempt?: () => void;
  /** Úklid, který jinak dělá šipka zpět; zavolá se až po dokončeném přejetí. */
  onLeave?: () => void;
};

export const SwipeGuardCtx = createContext<{ current: SwipeGuard | null } | null>(null);

/** Obrazovka řekne, jestli se z ní teď smí odejít přejetím. */
export function useSwipeGuard(guard: SwipeGuard) {
  const ref = useContext(SwipeGuardCtx);
  useEffect(() => {
    if (ref) ref.current = guard;
  });
  useEffect(() => () => { if (ref) ref.current = null; }, [ref]);
}

// Dotyk začal v místě, které se posouvá do strany samo, nebo v okně (Modal).
// Navigator si značku vyzvedne na začátku každého dotyku.
let touchTaken = false;
export const takeTouch = () => { touchTaken = true; };
export const readTakenTouch = () => {
  const v = touchTaken;
  touchTaken = false;
  return v;
};

/** Vodorovně posuvná řada. Dotyk v ní posouvá řadu, ne celou obrazovku. */
export function HorizontalScroll(props: ScrollViewProps) {
  const web = { dataSet: { hscroll: '1' } } as object; // pravidlo touch-action v App.tsx
  return (
    <View onTouchStart={takeTouch} {...web}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} {...props} />
    </View>
  );
}
