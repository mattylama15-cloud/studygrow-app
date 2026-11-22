// Supabase klient pro autentizaci uzivatele.
// Klice jsou verejne (publishable) — smi byt v klientovi.
// Tajemstvi (service_role) se do appky NIKDY nedava.

import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

const SUPABASE_URL = 'https://nyxzicxitwwtwkmwmqkj.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_a6KUunKYDMUzwCFgipu7yw_rspsxr8Z';

// Na webu: nechame Supabase automaticky zpracovat token z URL po navratu
// z overovaci maily / OAuth prihlaseni. Na nativu tokeny neresime pres URL.
const isWeb = Platform.OS === 'web';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    storage: AsyncStorage as any,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: isWeb,
    flowType: 'pkce',
  },
});
