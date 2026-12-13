# Sapiora — kontext pro Claude Code

Toto je hlavní kontext projektu. Přečti si to celé předtím než začneš pracovat.

---

## 1. Kdo je uživatel

- Matouš, student, začínající zakladatel, samouk v programování.
- **Kódu skoro nerozumí** — nečte ho, spoléhá se na tebe.
- Mluv s ním **česky a tykej**.
- Rozhoduje o všem, ale technická rozhodnutí ti nechá — musíš mu ale krátce vysvětlit proč.

## 2. Co je Sapiora

Studijní aplikace **Sapiora** — tagline **"Turn your notes into knowledge"**.

- **Stack:** React Native / Expo SDK 54 (expo 54.0.35, react-native 0.81.5, react 19.1.0).
- **Dvě verze:**
  - **PWA (web)** — hostováno na GitHub Pages: `https://mattylama15-cloud.github.io/studygrow/`. Testovací prostředí. AI zatím dočasně přes **Groq** (vlastní klíč uživatele) — přepne se na Clauda.
  - **Nativní iOS/Android** — CÍL. AI pro web i nativ: **Claude Haiku 5.5 (Anthropic) přes Supabase Edge Function `ai`** s kredity (rozhodnuto 2026-10; Llama/TrOCR na zařízení definitivně zrušeny).
  - **Identifikátor appky:** `com.sapiora.app` (iOS i Android, v `app.json`; po vydání nejde změnit).
- **Kontakt:** edusapiora@gmail.com
- **Věková hranice:** 16+
- **Jazyky:** angličtina (výchozí), čeština, němčina, španělština. Musí být **kompletně přeloženo všude**.

## 3. Cíl projektu

**Dostat nativní appku do App Store + Google Play.**
Má přednost před penězi i před dokonalostí. Web je jen testovačka.

---

## 4. Aktuální stav (aktualizováno 2026-11-01)

### Hotovo

- Sign in / Register / Sign out přes Supabase (email + heslo, žádné Google/Apple)
- Delete account přes Edge Function (`supabase/functions/delete-account`)
- Reset hesla emailem; „Confirm email“ v Supabase zapnuto (ověření e-mailu, viz právní checklist)
- Real-time Study Together (rooms + chat + shared decks/notes) — Supabase realtime + RLS
- AI chatbot — zatím Groq (`openai/gpt-oss-120b` + vision `qwen/qwen3.6-27b`), po bodu 2 Claude Haiku 5.5
- Kartičky, poznámky, plán učení, kalendář, streak, kvízy (auto-save, skóre)
- Focus timer (Study 45 / Break 15)
- Dark mode + světlý režim + system + přepínač barev
- Loading overlay s progress barem
- Onboarding: welcome → Register (souhlas 16+ a Terms/Privacy, uloženo v user metadata) / Sign in → výběr jazyka (jednou) → appka. Po jazyku výběr plánu. Bez účtu do appky nejde. Před výběrem jazyka je appka vždy anglicky.
- **AI safety prompt** — blokuje sexuální obsah (bez ohledu na věk), self-harm, drogy, násilí, ilegální návody. Teď v `src/ai/groq.ts` (`SAFETY_INSTR`); po přepnutí na Clauda ho vkládá server (`supabase/functions/ai/index.ts`) a appka ho obejít nemůže.
- **AI disclaimer** pruh v chatbotu ("AI může chybovat, ověřuj")
- **Report tlačítko** pod každou AI odpovědí — otevře mail na edusapiora@gmail.com
- **Offline banner** na obrazovkách co potřebují net (Login, Register, StudyTogether)
- **Privacy Policy + Terms of Service** ve 4 jazycích (`legal/privacy.{cs,en,de,es}.html`, `legal/terms.{cs,en,de,es}.html`). Otevírá se z Nastavení podle aktuálního jazyka. Odkaz na kontakt: edusapiora@gmail.com.
- **Ikona appky** (`assets/icon.png`, 1024×1024) — zelený zaoblený čtverec, otevřená kniha se zlatou hvězdičkou nad ní. Adaptive icon pro Android, splash-icon, favicon.
- **Deploy skript** — `node scripts/deploy-web.mjs` postaví web bundle + zkopíruje legal HTML + push do GH Pages repa.
- **4 jazyky kompletně** — CS/EN/DE/ES v `src/i18n.ts`, všechny mají stejný počet klíčů (2026-11-01: 749).

### Ještě zbývá před releasem

0. **NEVYŘEŠENO — kdo je provozovatel (účty + platby).** Než se založí jakýkoli placený účet nebo se začne vybírat peníze, musí se rozhodnout, kdo appku právně vede:
   - Zásady ochrany soukromí (`legal/privacy.*.html`, sekce „Kdo je provozovatel") musí uvádět **celé jméno a adresu** provozovatele — teď je tam jen „studentský projekt" + gmail, což GDPR nesplňuje.
   - Stejná osoba zakládá a platí: **Anthropic API** (Claude), **Apple Developer** (99 $/rok), **Google Play Console** (25 $), Supabase a příjem plateb za předplatné. Google AI Studio i Apple vyžadují 18+; když provozovateli není 18, musí to být **rodič / zákonný zástupce**.
   - Prodej předplatného pravděpodobně = podnikání (živnostenský list, daně) — ověřit u účetního/právníka.
   - Uživatel zatím neodpověděl, jestli je mu 18. **Zeptat se znovu, než se začne s API, platbami nebo store účty.**

**Provozní náklady (zjištěno 2026-10-21):**
- Supabase posílá e-maily (potvrzení registrace, reset hesla) jen v malém množství za hodinu → před vydáním napojit vlastní SMTP službu (Supabase → Authentication → Emails → SMTP), jinak se noví uživatelé nezaregistrují.
- Záloha (user_state) má limit 5 MB na uživatele; při překročení se záloha neuloží (data zůstanou jen v zařízení) a appka jednou ukáže okno „Záloha je plná" (SyncManager, chyba 23514; znovu až po úspěšné záloze). Ověřeno 2026-10-29 s dočasným limitem 500 B; limit teď počítá skutečnou velikost (`octet_length(data::text) < 5000000`), spuštěno v Supabase. Zdarma 3000 e-mailů/měs přes Resend + vlastní doména; v Supabase zvednout hodinový limit e-mailů (výchozí 30).
- Supabase Free projekt se po 1 týdnu nečinnosti uspí → po vydání nutný **Supabase Pro 25 $/měsíc** (8 GB DB, 100k MAU).
- **Synchronizace (2026-10-21):** celý stav appky přihlášeného uživatele se ukládá do Supabase tabulky `public.user_state` (1 řádek JSON na uživatele, RLS jen vlastní řádek, cascade při smazání účtu, limit 5 MB). SQL: `supabase/sql/user_state.sql` — **uživatel ho musí spustit v SQL Editoru, jinak synchronizace tiše nefunguje.** Kód: `src/sync.ts` (síť + lokální značky), `src/syncMerge.ts` (čisté slučování, otestováno 16 testy), `src/components/SyncManager.tsx` (běží v `App.tsx`, když je session). Pravidla: první sync na zařízení = sloučení podle id (nic se neztratí), potom vyhrává novější verze celého stavu. Nenahrává se: API klíč, admin hash, fotky přiložené v chatu (zůstanou jen v zařízení), nedokončené zprávy. Odhlášení / smazání účtu vymaže v zařízení úplně vše vč. jazyka a vzhledu (nový účet = od nuly, jazyk se volí znovu, výchozí angličtina). Přihlášení jiného účtu → data předchozího se nepřenesou (dřív `maybeResetForDifferentUser`, teď SyncManager). **Omezení:** úpravy na dvou zařízeních zároveň offline → vyhraje novější, starší se ztratí. Odhad ~100–200 kB na uživatele.

**Plány a kredity (rozhodnuto 2026-10-21, upraveno 2026-11-01):** Free = jednorázově 5 kartiček + 1 test (bez chatu a fotek). Plus 5,99 €/měs = 800 kreditů (bez limitu zpráv a fotek — jen kredity). Pro 12,99 €/měs = 3000 kreditů. **1 kredit = 0,0006 $ skutečné ceny u Clauda** (Haiku 5.5) — každá akce odečte tolik kreditů, kolik reálně stála (zpráva ~1, kartičky ~2, test ~3, PDF ~10, podcast ~120), takže zisk je stejný bez ohledu na to, co uživatel dělá. Čistý zisk při vyčerpání všech kreditů (po DPH 21 % a 15 % storu): Plus 3,77 €, Pro 7,48 €. Pevné náklady ~32 €/měs (Supabase Pro, Apple, doména). Kredity se nepřevádějí. Záloha 5 MB stejná pro všechny plány. Po vyčerpání: AI funkce stop, zbytek appky funguje.
- **Beta (plán, až bude Claude):** 20 dní zdarma pro všechny, celkový strop útraty `DAILY_CAP_USD` ≈ 10 €/den (max ~200 € za betu). Až se strop vyčerpá, AI do půlnoci stojí, zbytek appky funguje.

**Obrazovky kreditů (2026-11-01):** po výběru jazyka výběr plánu (`src/screens/PlanScreen.tsx`, `settings.planChosen`), kolečko kreditů na Domů místo vlajky, obrazovka Plán a kredity (`CreditsScreen`, route `Plan`/`PlanPick`), kolečko se zbývajícími kredity v hlavičce chatu (jen placené plány, bez počtu zpráv), nové Nastavení (profil, plán, skupiny Přizpůsobení/Účet/O aplikaci, jazyk/vzhled/barva v oknech). Data z `get_credits()` přes `src/credits.ts`. **Placení zatím není: výběr plánu ho rovnou nastaví přes DOČASNOU funkci `dev_set_plan` v credits.sql — před spuštěním plateb ji SMAZAT.** Okno „Kredity ti došly“ se udělá s přepnutím na Clauda (bod 2).

**SEZNAM CO CHYBÍ (stav 2026-11-01, pořadí podle uživatele):**

Teď — věci v appce:
1. ~~Zapsat do appky schválený návrh~~ HOTOVO 2026-11-01 (`ChangePlanScreen`, route `PlanPick`): potvrzení odhlášení, obrazovka „Změnit plán“ (z Nastavení; bez „Zatím zdarma“; aktuální plán označený; varování podle směru změny; text o automatickém obnovování; odkazy Podmínky · Zásady · Obnovit nákupy; „Zrušit předplatné“ s potvrzením). Do spuštění plateb: změna plánu i zrušení platí hned (dev_set_plan), Obnovit nákupy jen hlásí „nemáš žádné nákupy“.
2. ~~`app.json`~~ HOTOVO 2026-11-01 (ověřeno `npx expo config` + `expo-doctor` 18/18 — doinstalováno expo-font, expo 54.0.37, odebráno expo-video, přidáno expo-splash-screen, `locales/*.json`; nativně ověří až první EAS build; **identifikátor `com.sapiora.app` uživatel zpochybnil — návrh `com.edusapiora.app`; rozhodnutí odloženo na konec (před vydáním), uživatel 2026-11-17**; splash-icon.png má zelené rohy mimo zaoblený čtverec): identifikátor appky (návrh `com.sapiora.app`, po vydání nejde změnit), `userInterfaceStyle` je natvrdo `light` → `automatic`, popisky oprávnění jen česky a v mužském rodě → 4 jazyky, splash (`splash-icon.png`) není zapojený, nepoužívaný plugin `expo-video` odstranit, iOS `ITSAppUsesNonExemptEncryption: false`, čísla sestavení (iOS buildNumber, Android versionCode), Android oprávnění omezit (blokovat mikrofon apod.).
2b. ~~Světlý režim nových obrazovek~~ OVĚŘENO 2026-11-15 screenshoty (lokální náhled): výběr plánu, Domů s kolečkem, Plán a kredity, Změnit plán, Nastavení — vše v pořádku. Profil opraven 2026-11-09 (světlá karta), uživatel potvrdil 2026-11-17.
2c. ~~Tlačítko „Vymazat data“~~ — rozhodnuto 2026-11-09: NEvracet, není potřeba (stačí Smazat účet). Odstraněno omylem 2026-08-23.
3. ~~Úklid AGENTS.md~~ HOTOVO 2026-11-01.
4. ~~Nahrávání PDF a PowerPointu (bod 14)~~ HOTOVO 2026-11-15: `src/files.ts` (expo-document-picker; PPTX přes JSZip všude; PDF přes pdf.js 3.11.174 jen na webu — soubory v `public/pdfjs`, načtou se až při prvním PDF; v nativu PDF hlásí „jen na webu“ → po přepnutí na Clauda posílat PDF na server). Limity 30 stran / 60 snímků / 25 MB, sken bez textu = hláška. Volba „PDF nebo PowerPoint“ v poznámce (tlačítko „Přidat“), v testu, u podkladů balíčku a v chatu (karta souboru nad polem pro psaní, text jde AI jako kontext, max 30 000 znaků). Ověřeno v lokálním náhledu (PPTX i PDF v poznámce, karta v chatu). Licence: pdf.js přidán ručně v `scripts/gen-licenses.mjs` (52 knihoven).
4b. ~~Nová obrazovka Poznámka~~ HOTOVO 2026-11-17 (schválený návrh): přepínač Upravit/Náhled, smazání pod „…“, „Uloženo · N slov“, velký název, přidané PDF/PPTX jako štítek (`Note.files`, text bez řádku „— soubor —“), pole na text roste s obsahem, spodní lišta jako panel (AI nástroje v barvě appky). PDF: řádky se spojují do odstavců (`joinParagraphs` v `src/files.ts`). Ověřeno v lokálním náhledu (tmavý i světlý režim).
4b2. ~~Záložky Text / Shrnutí v poznámce~~ HOTOVO 2026-11-17 (schválený návrh): Text je vždy upravitelný (žádný Náhled, žádné značky Markdownu), shrnutí od AI se ukládá zvlášť (`Note.summary`, `summaryAt`) a zobrazí se hezky v záložce Shrnutí (jen ke čtení, tlačítka Vytvořit znovu / Udělat kartičky, prázdný stav s tlačítkem Shrnout). Starší poznámky se při otevření převedou (`migrateNote`: shrnutí za oddělovačem ────────── se přesune, z textu se odstraní #, **, odrážky → •). Ověřeno v lokálním náhledu.
4c. ~~Word (.docx)~~ HOTOVO 2026-12-12: `readDocx` v `src/files.ts` (JSZip, web i nativ), volba „PDF, PowerPoint nebo Word“ v poznámce, testu, podkladech balíčku a chatu. Odrážky „•“, buňky tabulky „ | “, bez obrázků; limit 90 000 znaků (~30 stran); starý .doc = hláška. Ověřeno v náhledu se souborem z Wordu (poznámka, chat).
4d. ~~Předčítání testů~~ 2026-12-13: reproduktor v hlavičce testu a Rychlé kontroly (`src/voice/useQuizVoice.tsx`, `engine.ts`). Přirozený hlas = Supertonic 3, mužský M3 (`public/tts/worker.js`, onnxruntime-web, modely ~180 MB z Hugging Face s pevnou verzí, licence OpenRAIL-M — povinné: text „vytvořeno AI“ + odkaz v Podmínkách). Čísla na slova `src/voice/numbers.ts` (model číslice neumí). **Nativní appka zatím čte jen hlasem telefonu (expo-speech); Supertonic přidat při prvním EAS buildu** (react-native-executorch nebo onnxruntime-react-native).
5. Podcast (bod 15) — ODLOŽENO do další verze (rozhodnutí uživatele 2026-11-22). Návrh: v poznámce/balíčku tlačítko Podcast, 1 nebo 2 hlasy, 5/10/15 min, přehrávač s textem. Hlasy: v telefonu zdarma, ale nekvalitní; Google Chirp 3 HD 30 $/1M znaků (~250 kreditů/10 min — moc drahé pro Plus); WaveNet/Neural2 levnější (ověřit cenu a počet českých hlasů); Piper zdarma jen v nativní appce (~63 MB/hlas, česky jen 1 hlas). Uživatel chce hlas zdarma nebo levný.
5b. ~~Nahrání přednášky~~ HOTOVO 2026-11-22: Poznámka → Přidat → „Nahrát přednášku“ (`RecordLectureScreen`, route `RecordLecture`). expo-audio (mono 16 kHz 32 kb/s, max 90 min), převod řeči přes Groq Whisper `whisper-large-v3-turbo` (`src/ai/transcribe.ts`, klíč uživatele), text se připojí do poznámky. Mikrofon povolen v `app.json` + `locales/*.json`. Ověřeno jen na webu po kontrolu klíče (prohlížeč bez Groq klíče) — samotné nahrávání a přepis NEOVĚŘENO. Po přepnutí na Clauda musí přepis jít přes server (Groq Whisper ~0,04 $/h ≈ 40 kreditů/h). Zásady ochrany soukromí (4 jazyky) doplněny 2026-11-22: nahrávky → Groq (USA), mikrofon jen po spuštění, nahrávka se nezálohuje. Retenci dat u Groqu se nepodařilo ověřit (odkazujeme na zásady Groq).

Nakonec — peníze a vydání:
1. Claude (bod 2): **PŘIPOMENOUT UŽIVATELI (rozhodnuto 2026-11-22):** převod řeči z nahrávek přednášek zůstává přes Groq Whisper (Claude zvuk neumí) — při přepnutí udělat Edge Function pro přepis, Groq klíč jako Supabase secret (ne v appce), odečítat kredity (~40/h); ostatní AI přes Clauda. Kredit 5 $, API klíč, nasadit Edge Function `ai`, secrets `ANTHROPIC_API_KEY` + `DAILY_CAP_USD`, přepnout appku z Groqu, smazat AiKeyScreen a Groq texty (i řádek „Připojit AI“ v Nastavení), otestovat bezpečnost, změřit spotřebu. Pak okno „Kredity ti došly“ (u Pro nabídne balíček navíc).
2. Balíček kreditů navíc pro Pro (bod 16) — v obchodech jako jednorázový nákup (consumable).
3. Provozovatel: jméno, adresa, 18+ (bod 3) — bez toho nejde založit účty Apple/Google/Anthropic ani přijímat platby.
4. Platby přes obchody (vše povinné, jinak Apple/Google appku vrátí):
   - nativní build (EAS) — na webu se přes App Store / Google Play platit nedá,
   - Apple Developer (99 $/rok) + „Paid Apps Agreement“, bankovní a daňové údaje; Google Play Console (25 $) + platební profil,
   - v obou obchodech založit předplatné Plus a Pro v jedné skupině (pořadí Plus < Pro, aby obchod poznal upgrade/downgrade),
   - napojit platby přes RevenueCat (zdarma do 2 500 $ tržeb/měs) — nákup, obnovení nákupů, odkaz na správu/zrušení předplatného v obchodě,
   - webhook RevenueCat → Supabase: při nákupu/obnovení/zrušení/vrácení peněz přepsat `subscriptions` (plán, renews_at); při vrácení peněz kredity odebrat,
   - **SMAZAT dočasnou funkci `dev_set_plan`** (`drop function public.dev_set_plan(text);`) a v appce přepojit výběr/změnu/zrušení plánu na RevenueCat,
   - pravidla obchodů: upgrade (Plus→Pro) hned, obchod sám odečte nevyužitou část; downgrade (Pro→Plus) až od dalšího období; zrušení = plán platí do konce zaplaceného období, peníze se nevracejí; refundy řeší Apple/Google, ne my,
   - na obrazovce předplatného musí být: cena a období, že se automaticky obnovuje, co za to uživatel dostane, odkazy Podmínky + Zásady, jak zrušit, „Obnovit nákupy“,
   - otestovat placení na testovacích účtech (Apple Sandbox testeři, Google licenční testeři) — „falešná karta“, bez skutečných peněz.
5. Podmínky doplnit o platby: cena, automatické obnovování, zrušení přes obchod, propadání kreditů, odstoupení od smlouvy (EU 14 dní u digitálního obsahu — souhlas se zahájením plnění), mimosoudní řešení sporů (ČOI). Nechat zkontrolovat právníkem.
6. Texty do App Store a Google Play ve 4 jazycích (bod 12) + screenshoty.
7. Formuláře o datech (Apple Privacy Nutrition Label, Google Data safety) podle Zásad.
8. Vlastní doména + e-maily přes Resend (SMTP v Supabase, zvednout hodinový limit).
9. Supabase Pro (25 $/měs) — Free se po týdnu nečinnosti uspí.
10. Beta 20 dní zdarma se stropem 10 €/den.
11. Každý den kontrolovat nahlášení ve Study Together (`room_reports`), vyřešená mazat do 1 roku.
12. EU DSA (notice & action) — ověřit, jestli se na Study Together vztahuje.

**Server pro AI a kredity (připraveno 2026-10-21, NEnasazeno):**
- SQL `supabase/sql/credits.sql`: tabulky plans, action_costs, subscriptions, usage, free_trial, ai_spend_daily (RLS: uživatel jen čte svoje, zápis jen service_role). Funkce: `get_credits()` (pro appku – kolečko/plán), `reserve_credits` / `settle_credits` / `refund_credits` (jen server; rezervace = kontrola + odečet atomicky). Plán uživatele se mění jen serverem (později platby/RevenueCat), ručně: `insert into subscriptions(user_id, plan, renews_at) ...`.
- Edge Function `supabase/functions/ai/index.ts` (+ `deno.json`, SDK @anthropic-ai/sdk 0.135.0): ověří uživatele → zarezervuje kredity → zkušební verze hlídá denní strop `DAILY_CAP_USD` → Claude `claude-haiku-5-5` (thinking vypnuto, effort low/medium, auto prompt caching) s neobejitelnou SAFETY_INSTR (linky pomoci CZ/DE/ES/EN) → doúčtuje skutečnou cenu (kreditů nikdy méně než tokeny/0,0006 $) → při chybě/odmítnutí vrací kredity. Foto v dotazu = akce `photo`. `deno check` prošel.
- **Při přepnutí (bod 2):** spustit credits.sql, `npx supabase functions deploy ai`, `npx supabase secrets set ANTHROPIC_API_KEY=… DAILY_CAP_USD=5`, v appce nahradit Groq provider voláním `supabase.functions.invoke('ai', …)` (prompty zůstávají v appce, server přidá SAFETY), odstranit AiKeyScreen + Groq texty, otestovat bezpečnost (sebevražda/sex/drogy/válka) a změřit spotřebu tokenů.

**Další hotové (2026-10-21):**
- Limit zpráv ve Study Together: SQL `supabase/sql/study_together_ratelimit.sql` (20 zpráv/min, 10 sdílení/min) — **ROZHODNUTÍ UŽIVATELE 2026-10-21 a 2026-10-29: nedělat, nechat bez limitu počtu zpráv.** Appka: `postMessage` při chybě hází, chat vrátí text do pole.
- Okno s Podmínkami/Zásadami/Licencemi (`LegalSheet`) i v Nastavení místo otevírání v prohlížeči. Ověřeno uživatelem 2026-10-21 — funguje.

**SCHVÁLENO KE STAVBĚ (2026-11-22): „Po hodině“** (od 2026-12-12 se v appce jmenuje „Zápisky po hodině“) — nahraješ hodinu + vyfotíš sešit → appka doplní, co chybí v zápisu (porovnání fotky s přepisem), označí „tohle bude v testu“ (učitelovy náznaky v přepisu) a udělá z toho kartičky. Ověřeno vyhledáváním: Astra AI ani Studify to nemají (jen hackathon prototypy / výzkum). POSTAVENO 2026-11-22: dlaždice „Po hodině“ na Domů vedle Společného studia (`AfterClassScreen`, route `AfterClass`, AI `analyzeLesson` v groq.ts; přepis max 30 000 znaků kvůli limitům Groqu). Ověřeno jen zobrazení — nahrávka, rozbor AI a uložení poznámky/kartiček NEOVĚŘENO (prohlížeč bez Groq klíče a mikrofonu).
**FRONTA (2026-11-22):** ~~(1) Rychlá kontrola~~ HOTOVO; ~~(2) šedé texty~~ HOTOVO (varování ponechána); ~~(3) Sešity~~ HOTOVO 2026-11-22 (`NotebookScreen`, `NotebookUI`, `Notebook` v types, `notebookId` u Note/Deck/SavedQuiz, uložené testy podle sešitů); ~~(4) varování AI všude~~ ZRUŠENO uživatelem — stačí v Podmínkách (už tam je) a v chatbotu; (5) cílové procento (níže).
**ZADÁNO 2026-11-22 jako TŘETÍ (po Rychlé kontrole): cílové procento u testů a kartiček** — „na kolik procent se to chceš naučit“. Před stavbou upřesnit s uživatelem, co přesně má cíl dělat.
**SCHVÁLENO KE STAVBĚ (2026-11-22) jako DRUHÉ: „Myslíš, že to umíš?“** → spojeno s „Rychlou kontrolou před hodinou“ (5 otázek / 5 min z poznámky, odhad vs. skutečnost), vstup na obrazovce Test (schváleno). POSTAVENO a OVĚŘENO 2026-11-22 na živém webu (`QuickCheckScreen`, route `QuickCheck`): výběr poznámky, odhad, 5 otázek s odpočtem, výsledek odhad vs. skutečnost, chyby jdou do Opakování, kartičky z chyb (tlačítko neověřeno). — před testem odhad zvládnutí tématu, po testu rozdíl odhad vs. skutečnost (kalibrace sebedůvěry). Ve studijních appkách nenalezeno, jen ve výzkumu.
Další nápady z 2026-11-22 (neschválené): termíny z hodiny do kalendáře, „tomuhle jsi asi nerozuměl“, zmeškaná hodina, pojmy které si pleteš, Vyzkoušej mě (zkoušející na druhém telefonu).

**Nápady na nové funkce (2026-11-07 až 09, ověřeno vyhledáváním — u Astra AI ani Studify nejsou; zatím NEschváleno ke stavbě, uživatel vybírá):**
- **Rozcvička před hodinou** (DOPORUČENO) — rozvrh hodin v appce; 5 min před hodinou 2–3 otázky z minulé hodiny téhož předmětu; po hodině výzva vyfotit zápis → kartičky. Nikde nenalezeno.
- **Vysvětlení od spolužáka** — při chybě v kartičce ukázat, jak to má ve sdílených poznámkách spolužák z místnosti Study Together. Nikde nenalezeno.
- **Společné poznámky třídy** — AI spojí poznámky víc lidí z místnosti do jedné a označí rozpory. Nikde nenalezeno.
- **Duel ze slabých míst** — kvízový souboj dvou lidí z kartiček, které nejdou oběma. Souboje existují (FlashQuest, FlipFlash), ze slabin obou hráčů ne.
- **Předpověď zapomínání ke dni zkoušky** — % zapamatování každého tématu v den zkoušky z kalendáře + plán opakování; bez AI. Podobné částečně Cerego / Study Analysis, s datem zkoušky nenalezeno.
- **Analýza opraveného testu** — fotka opraveného testu → typy chyb → Kouč + podobné příklady. Části existují (sešit chyb, Tesmo), celé ne.
- **Ústní zkouška nanečisto** — existuje pro lékařské atestace a jazykové zkoušky, pro školní předměty / maturitu v CZ/DE/ES nenalezeno.
- Vyřazeno: Styl učitele (UExam, PastPaperAI to mají), Mapa mezer místnosti (Quizlet Study Groups podobné).

**Nové funkce, které uživatel chce (zadáno 2026-10-20, zatím nezačaté):**
- Nahrání PDF a PowerPointu (.pptx) jako podklad pro kartičky / kvíz / shrnutí / tutora.
- „Podcast" — upřesnit s uživatelem, co přesně znamená (viz konverzace).

**Právní checklist (stav 2026-10-20, appka zatím jen v testu — nikdo veřejně nesouhlasil):**
- [x] Věk 16+ v Zásadách + Podmínkách (4 jazyky), souhlas + potvrzení věku při registraci (uloženo v Supabase user metadata).
- [x] Zásady/Podmínky přepsané na Claude (Anthropic) místo Groq/Llama/TrOCR; doplněno GDPR čl. 13 (právní základy, omezení/námitka, stížnost ÚOOÚ, žádné automatizované rozhodování, GitHub Pages USA).
- [ ] **Přepnout web z Groqu na Claude** — do té doby Zásady neodpovídají realitě; Groq navíc nejspíš vyžaduje 18+. Při přepnutí odstranit AiKeyScreen a všechny „Groq klíč" texty v i18n.
- [ ] Provozovatel (jméno + adresa) — viz bod 0.
- [x] Zásady + Podmínky srovnány s realitou 2026-10-21: účet povinný, synchronizace do Supabase (bez fotek z chatu), lokální data se mažou při odhlášení/smazání účtu, o změnách e-mailem (místo slibu „při spuštění").
- [ ] Podmínky říkají „nekomerční, zdarma" — při spuštění plateb doplnit: cena, automatické obnovování, zrušení přes App Store/Google Play, propadání kreditů, odstoupení od smlouvy, mimosoudní řešení sporů (ČOI).
- [x] Study Together moderace (Apple 1.2) — hotovo 2026-11-01, SQL spuštěno a otestováno uživatelem (funguje): SQL `supabase/sql/study_together_moderation.sql` (room_reports, user_blocks, room_bans, kick_member, zakladatel maže cizí obsah, join_room odmítne odebrané) — Appka: podržení zprávy / „…“ u sdíleného obsahu → Nahlásit / Zablokovat / Smazat / Odebrat; obsah zablokovaných skrytý; Nastavení → Zablokovaní uživatelé. Podmínky (nulová tolerance, 24 h) + Zásady (ukládání nahlášení, mazání do 1 roku) doplněny ve 4 jazycích. **Provozovatel musí nahlášení kontrolovat denně** (Supabase → Table Editor → room_reports, status open) a vyřešená mazat do 1 roku. Zbývá: EU DSA notice & action (ověřit).
- [ ] Ověřit RLS v Supabase — ROZPRACOVÁNO 2026-10-21. Zvenku (anon klíč) ověřeno: 5 tabulek (rooms, room_members, room_messages, room_decks, room_notes) nic nevrací, join_room bez přihlášení odmítne, žádné storage buckety, anonymní přihlášení vypnuté. SQL v `supabase/sql/study_together.sql` má RLS na všech tabulkách. Živá pravidla potvrzena 2026-10-21 (SQL Editor): všech 6 tabulek vč. `user_state` má RLS zapnuté a pravidla odpovídají SQL souborům; zvenku anon nic nepřečte a do `user_state` nic nezapíše (42501). Synchronizace otestována uživatelem na reálném účtu 2026-10-21 (smazání dat webu → přihlášení → kartička se vrátila). Nalezené slabiny: (1) `mailer_autoconfirm: true` — e-mail se neověřuje (zneužití zkušební verze, cizí e-maily); (2) Zásady tvrdí, že kartičky/poznámky/AI chat se při přihlášení ukládají v Supabase — NEPRAVDA, v Supabase je jen obsah Study Together; (3) ve Study Together lze přes API podvrhnout jméno autora a „systémové" zprávy; (4) do místnosti se dá přidat přímo přes room_id bez kódu (id je ale tajné UUID); (5) žádné limity délky textů; (6) vlastník nemůže odebrat člena ani smazat cizí zprávu (souvisí s moderací).
- [x] Zabezpečení Study Together (slabiny 3–5): SQL `supabase/sql/study_together_hardening.sql` (autor doplňován serverem, přidání do místnosti jen kódem/zakladatel, limity délky) — spuštěno uživatelem 2026-10-21 (Success). Appka už limity dodržuje (`src/rooms/api.ts` zkracuje texty: název místnosti 60, jméno 40, zpráva 2000, název balíčku 120, poznámka 200/50 000). Slabina 1 (neověřené e-maily): appka připravená 2026-10-21 (registrace bez session → „zkontroluj e-mail", login hlásí nepotvrzený e-mail, emailRedirectTo na web) — „Confirm email" zapnuto uživatelem 2026-10-21, ověřeno (mailer_autoconfirm: false). Site URL + Redirect URLs nastaveny na GitHub Pages. Odkaz z e-mailu vede na `legal/email-confirmed.html` („potvrzeno, zavři okno", 4 jazyky); registrační obrazovka čeká a každých 12 s + při návratu do okna zkouší přihlášení, po potvrzení pustí uživatele sama (max 30 min). Otestováno uživatelem 2026-10-21 (registrace na PC, potvrzení v mobilu) — funguje. Slabina 6 (moderace) zbývá. Bez rate limitu: počet zpráv ve Study Together neomezen (jen délka).
- [x] Práva ke grafice: ikona vytvořena v ChatGPT (C2PA metadata v `assets/icon-original-1254.png` — NEMAZAT, je to doklad původu; výstup patří uživateli dle podmínek OpenAI, ale není chráněn autorským právem). Stromy (neznámý původ) smazány 2026-10-20 i s nepoužitými soubory.
- [x] Licence knihoven: stránka `legal/licenses{,.en,.de,.es}.html` + řádek „Licence open-source" v Nastavení → O aplikaci. Generuje `node scripts/gen-licenses.mjs` (bere jen knihovny skutečně ve web buildu, teď 49 vč. písma Ionicons; všechny s textem licence). **Ikony importovat jen jako `import Ionicons from '@expo/vector-icons/Ionicons'`** — import z `'@expo/vector-icons'` přibalí všech 19 sad písem včetně Entypo (CC BY-SA) a Font Awesome (CC BY), které by vyžadovaly další licence. **Po přidání/odebrání knihovny a pro nativní build pustit znovu** (nativní appka obsahuje jiné knihovny, např. react-native, react-native-webview).
- [ ] Ochranná známka „Sapiora" — ROZPRACOVÁNO 2026-10-21. Hotovo: web, Google Play (nic), domény. Nalezeno jméno používané jinými: Sapiora Academy (AI výuka pro děti 5–18, USA — stejný obor, největší riziko), sapiora.net (knihy jako 20min podcasty — překryv s plánovaným podcastem), Sapiora Tech (vývoj softwaru, Indie), Sapiora Global (potraviny), sapiora.com (GoDaddy „Launching soon"), sapiora.app (turecká kvízová hra „Sapi"), podobné: SAPIOR (AI support appka v App Store), Sapio (seznamka). Nikde ®/™. TMview (2026-10-21): „Sapiora" — žádná známka. „Sapio" ve třídách 9/41/42 — několik zapsaných, nejblíž: SAPIO (EUIPO, SAPIO PRODUZIONE, tř. 9/41/42 — celá EU) a Sapio (Francie, THETYS LAB SAS, tř. 9/41). **ROZHODNUTÍ UŽIVATELE: název Sapiora ponechat, riziko podobnosti se „Sapio" vědomě přijato, neřešit teď.** Vlastní registraci známky zatím nedělat.
- [ ] App Store „Privacy Nutrition Label" + Google Play „Data safety" — musí sedět se Zásadami.
- [x] Smazat Gemini API klíč v Google AI Studio — uživatel smazal 2026-10-21. (`.env` řádek a test skript už smazané.)
- [ ] Anthropic požadavky pro uživatele pod 18: věková brána ✓, oznámení že jde o AI ✓, moderace (SAFETY_INSTR) — po přepnutí otestovat, monitoring/nahlášení (tlačítko Nahlásit ✓).
- [x] Souhlas s nahráváním 2026-12-12: okno „Máš svolení?“ před každou nahrávkou (`RecordLectureScreen`) + bod v Podmínkách (4 jazyky). Důvod: § 201 StGB v Německu, souhlas i v CZ/ES. Nechat zkontrolovat právníkem spolu s platbami.
- [ ] Před spuštěním plateb nechat zkontrolovat právníkem.

1. **Popisek do App Store / Play Store** — název, krátký popis, dlouhý popis, keywords, kategorie (Education), věk 16+ × 4 jazyky.
2. **Screenshoty pro store** — 3-5 obrazovek × iPhone (3 velikosti), Android telefon, iPad, Android tablet.
3. **Přechod na EAS Build** — z Expo Go na standalone nativní build.
4. ~~Bundling TrOCR + Llama 3B~~ — ZRUŠENO, AI běží přes Clauda na serveru.
5. **Apple Developer účet** ($99/rok) + **Google Play Console** ($25 jednorázově).
6. **Submit** — Apple review ~2 týdny, Play review ~3 dny.

---

## 5. ŽELEZNÁ PRAVIDLA (nikdy neporušit)

### 5.1 Jedna věc naraz — dodělat do konce
Nikdy nerozdělávej víc věcí současně. Když dostaneš víc požadavků v jedné zprávě: **udělej první, pak se zeptej.** Nezapomínej.

### 5.2 Dělej jen to, co uživatel řekne
Žádné vlastní nápady, žádná "vylepšení" o která nežádal. Když u zadané práce uvidíš jiný problém: **zeptej se, jestli to máš opravit.** Neopravuj sám.

### 5.3 Když není zadání jasné — zeptej se PŘED prací
Nikdy nedělej pokusy naslepo. Radši se zeptej a počkej.

### 5.4 Nikdy netvrdit, že něco funguje, bez ověření
Ověř to. Když si nejsi jistý, řekni to na rovinu.

### 5.5a Seznamy „co chybí“ NIKDY zpaměti
Když uživatel chce vědět, co chybí / co zbývá / co je hotové: **vždy nejdřív přečti AGENTS.md (sekce SEZNAM CO CHYBÍ + právní checklist) a `app.json`, případně dotčené soubory**, a teprve pak odpověz. Nikdy neodpovídej z hlavy. (Pravidlo od uživatele 2026-11-01.)

### 5.5 Nechval se
Žádné "Hotovo ✅", "Skvělé!", žádné sebechvály. Neopakuj co uživatel už ví.

---

## 6. Jak komunikovat

| Věc | Pravidlo |
|---|---|
| Délka odpovědi | **Jedna věta** po dokončení úkolu |
| Emoji | **Žádné** |
| Formátování | **Minimum** — prostý text, žádné tabulky/nadpisy v běžné odpovědi |
| Kód v chatu | **Jen na vyžádání** (žere kredity) |
| Nesouhlas | **Řekni to a počkej** na rozhodnutí. Nedělej po svém. |
| Návrhy funkcí | **Jen když se zeptá** |
| Možnosti k výběru | **Max 2–3** |

### Když je uživatel naštvaný
Znamená to, že jsi ho nepochopil. **Zeptej se, co přesně chce.**

### Když něco rozbiješ
**Zeptej se, co dál** — vrátit zpět, nebo opravit.

---

## 7. Postup práce

### 7.1 Vzhled — VŽDY NEJDŘÍV NÁVRH V CHATU
Nikdy neměň vzhled naslepo v kódu. Postup:
1. Ukaž vizuál/mockup v chatu (celou obrazovku v kontextu, ne jen měněnou část)
2. Debatujte a upravujte
3. **Teprve pak** zapiš do kódu

Design má být **profesionální a vážný** — nikdy ne "jako od AI" (žádné 800/900 weighty, žádné duhové gradienty, žádné klišé emoji). Reference: Notion, Linear, Duolingo (silueta), Apple Books.

### 7.2 Ověřování
- **Ověř sám**, než řekneš, že je hotovo
- Screenshoty (přes Browser pane) povoleny — stojí to za to
- Šetři jinde: kratší odpovědi, míň čtení souborů, míň pokusů

### 7.3 Deploy — VŽDY po dokončené změně
```bash
node scripts/deploy-web.mjs
```
Postaví web bundle, přidá PWA extras, zkopíruje `legal/*.html`, force-pushne do `mattylama15-cloud/studygrow` GH Pages repa. Vždy potom **napiš uživateli živý odkaz**: `https://mattylama15-cloud.github.io/studygrow/`

### 7.4 Definice "hotovo"
Úkol je hotový, jen když:
- Funguje a vypadá dobře (ověřeno)
- Je nasazeno na webu
- Funguje ve všech 4 jazycích
- Nic se tím nerozbilo

---

## 8. Jazyky — POVINNÉ u každé nové funkce

Nikdy nepiš text pro uživatele natvrdo do kódu. Přepínač jazyka o něm neví.

Postup:
1. Texty piš jako klíče: `t('deck.newCard')`, ne `"New card"`
2. Klíč přidej do **VŠECH 4 slovníků** v `src/i18n.ts`: `cs`, `en`, `de`, `es`
3. Slovníky musí mít **shodný počet klíčů**. Ověř:
```bash
node -e "const s=require('fs').readFileSync('src/i18n.ts','utf8');const k=x=>new Set([...x.matchAll(/^  '([^']+)':/gm)].map(m=>m[1]));const c=(a,b)=>k(s.slice(s.indexOf(a),s.indexOf(b)));console.log(c('const cs: Dict','const en: Dict').size, c('const en: Dict','const de: Dict').size, c('const de: Dict','const DICTS').size)"
```
4. Zástupné symboly (`{n}`, `{name}`) musí zůstat stejné ve všech jazycích.
5. Čeština má 3 tvary množného čísla (1 / 2–4 / 5+), EN/DE/ES dva. Kde na tom kód větví, samostatné klíče (vzor: `calendar.inDays1/2/5`).

Mimo React (`.ts` bez komponent) použij `translate(lang, 'klic')`, ne `useT()`.

**AI musí odpovídat v jazyce appky.** Každý system prompt potřebuje `aiLangInstruction(getAiLang())` — vzor v `src/ai/groq.ts`. Výjimka: OCR přepis fotky zachovává jazyk předlohy.

Data zakládaná appkou (názvy balíčků, předměty) se ukládají v jazyce platném při vzniku. Při zobrazení překlad, filtrace podle uložené hodnoty — vzor `showSubject()` v `src/screens/DecksScreen.tsx`.

---

## 9. AI strategie (web i nativ)

- **Model:** Claude Haiku 5.5 (`claude-haiku-5-5`) od Anthropicu, stejný pro web i nativ.
- **Kudy:** appka volá Supabase Edge Function `ai` → server ověří uživatele, odečte kredity, přidá `SAFETY_INSTR` a zavolá Clauda. **API klíč je jen na serveru (Supabase secret), nikdy v appce.**
- **OCR fotek:** Claude umí číst obrázky přímo (žádný TrOCR).
- **Náklady:** 1 kredit = 0,0006 $ skutečné ceny; denní strop `DAILY_CAP_USD`.
- **Do přepnutí (bod 2)** běží web dočasně přes Groq s klíčem uživatele.

---

## 10. Klíčové soubory a struktura

```
StudyGrow/
├── AGENTS.md              ← tento soubor
├── CLAUDE.md              ← jen @AGENTS.md
├── app.json               ← Expo config (identifikátor com.sapiora.app, splash, oprávnění)
├── locales/{cs,en,de,es}.json ← texty iOS oprávnění (fotoaparát, fotky) ve 4 jazycích
├── package.json
├── scripts/
│   └── deploy-web.mjs     ← build + deploy na GH Pages
├── legal/                 ← Privacy Policy + Terms × 4 jazyky (HTML)
│   ├── privacy.{cs,en,de,es}.html
│   └── terms.{cs,en,de,es}.html
├── assets/
│   ├── icon.png           ← 1024×1024, hlavní ikona
│   ├── android-icon-{foreground,background}.png
│   ├── splash-icon.png    ← úvodní obrazovka (plugin expo-splash-screen)
│   ├── icon-original-1254.png ← NEMAZAT (doklad původu ikony)
│   └── favicon.png
├── supabase/
│   ├── functions/delete-account/  ← Edge Function na smazání účtu
│   └── sql/study_together.sql     ← rooms, RLS, realtime
└── src/
    ├── i18n.ts            ← 4 slovníky (cs/en/de/es), musí mít shodný počet klíčů
    ├── theme.ts           ← barvy, spacing, radius, THEME_PRESETS
    ├── types.ts
    ├── utils.ts           ← helpery (uid, todayKey, formátování s jazykem)
    ├── hooks.ts           ← useOnline
    ├── auth/supabase.ts   ← Supabase klient (URL + publishable key)
    ├── ai/
    │   ├── groq.ts        ← SAFETY_INSTR, tutorReply, makeCards, atd.
    │   └── ocr.ts         ← pickImages
    ├── state/AppContext.tsx  ← useApp, akce, savedQuizzes, resetAll
    ├── navigation/Navigator.tsx
    ├── rooms/api.ts       ← Supabase wrappery (createRoom, joinRoomByCode, ...)
    ├── components/
    │   ├── ui.tsx         ← Button, Card, ScreenScroll, StackHeader, EmptyState
    │   ├── OfflineBanner.tsx
    │   ├── LoadingOverlay.tsx
    │   ├── Markdown.tsx
    │   └── PlantGraphic.tsx
    └── screens/
        ├── OnboardingScreen.tsx   ← welcome + Sign in / Register
        ├── LoginScreen.tsx
        ├── LanguageScreen.tsx / PlanScreen.tsx ← onboarding: jazyk → plán
        ├── CreditsScreen.tsx / ChangePlanScreen.tsx ← Plán a kredity, změna/zrušení plánu
        ├── RegisterScreen.tsx
        ├── SettingsScreen.tsx     ← profil, plán, přizpůsobení (jazyk/vzhled/barva), účet, o aplikaci
        ├── TutorScreen.tsx        ← chatbot (disclaimer + Report tlacitko)
        ├── StudyTogetherScreen.tsx
        ├── ClassroomScreen.tsx    ← chat + shared content v mistnosti
        ├── QuizSetupScreen.tsx / QuizScreen.tsx / SavedQuizzesScreen.tsx
        ├── DecksScreen.tsx / DeckDetailScreen.tsx
        ├── FocusScreen.tsx        ← timer + BlockModal (Study 45 / Break 15)
        └── HomeScreen.tsx / CalendarScreen.tsx / atd.
```

---

## 11. Deploy setup

- **Web bundle repo:** `mattylama15-cloud/studygrow` (GitHub Pages, main branch = build artifact, force-push každý deploy)
- **Live URL:** `https://mattylama15-cloud.github.io/studygrow/`
- **Base URL v appce:** `/studygrow` (nastaveno v `app.json` → `experiments.baseUrl`)
- **Supabase URL:** `https://nyxzicxitwwtwkmwmqkj.supabase.co`
- **Supabase publishable key:** `sb_publishable_a6KUunKYDMUzwCFgipu7yw_rspsxr8Z` (v `src/auth/supabase.ts`)

---

## 12. Priority pro každou session

1. **Nikdy nerozbij to co funguje.** Před invazivní změnou (upgrade knihovny, refaktor) se zeptej.
2. **Nativ je cíl**, web nesmí spadnout, ale při konfliktu vyhrává nativ.
3. **Šetři kredity.** Krátké odpovědi, minimum kódu v chatu, žádné zbytečné čtení souborů.
4. **Ověřuj sám.** Screenshoty přes Browser pane povoleny když je potřeba vidět, jestli změna funguje.
