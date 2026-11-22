// Edge Function: smazani vlastniho Supabase uctu.
//
// Klient posle POST s Authorization: Bearer <access_token>. Funkce:
//  1) overi token → dostane user_id
//  2) service_role klicem smaze uzivatele z auth.users (kaskadove smaze vsechna jeho data)
//
// Nasazeni: `npx supabase functions deploy delete-account`
// Klienti volaji: supabase.functions.invoke('delete-account')

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req) => {
  // Preflight CORS pro prohlizec (PWA).
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS });
  }
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405, headers: CORS });
  }

  try {
    const authHeader = req.headers.get('Authorization') ?? '';
    if (!authHeader.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'missing_token' }), { status: 401, headers: { ...CORS, 'content-type': 'application/json' } });
    }
    const token = authHeader.slice('Bearer '.length);

    const url = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    if (!url || !serviceKey) {
      return new Response(JSON.stringify({ error: 'server_misconfigured' }), { status: 500, headers: { ...CORS, 'content-type': 'application/json' } });
    }

    // Klient se service role — muze cist z auth.users a mazat uzivatele.
    const admin = createClient(url, serviceKey);

    // Overime token → dostaneme user
    const { data: userData, error: userErr } = await admin.auth.getUser(token);
    if (userErr || !userData?.user) {
      return new Response(JSON.stringify({ error: 'invalid_token' }), { status: 401, headers: { ...CORS, 'content-type': 'application/json' } });
    }
    const userId = userData.user.id;

    // Smazani uctu. Kaskadove smaze i vsechna data v ostatnich tabulkach (kartichky, poznamky, ...)
    // za predpokladu, ze cizi klice v db maji ON DELETE CASCADE. Tabulky teprve pridame.
    const { error: delErr } = await admin.auth.admin.deleteUser(userId);
    if (delErr) {
      return new Response(JSON.stringify({ error: 'delete_failed', detail: delErr.message }), { status: 500, headers: { ...CORS, 'content-type': 'application/json' } });
    }

    return new Response(JSON.stringify({ ok: true }), { headers: { ...CORS, 'content-type': 'application/json' } });
  } catch (e) {
    return new Response(JSON.stringify({ error: 'internal', detail: String(e) }), { status: 500, headers: { ...CORS, 'content-type': 'application/json' } });
  }
});
