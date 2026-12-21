# ZERO2IRON | Athlete & Coach Dashboard

Český projekt Next.js App Router / TypeScript / Tailwind / Recharts. Všechny devět záložek je vytvořeno. Bez konfigurace používá **syntetická DEMO data**, nikoli skutečná data sportovce.

## Spuštění

1. Nainstalujte Node.js 20+.
2. Ve složce projektu spusťte `npm install`.
3. Spusťte `npm run dev` a otevřete `http://localhost:3000`.
4. Pro nasazení nastavte hodnoty z `.env.example` do `.env.local`. Nikdy nevkládejte servisní klíče do proměnných `NEXT_PUBLIC_*`.

## Přístup a databáze

- V produkci nastavte `OWNER_PASSWORD`, náhodný dlouhý `SESSION_SECRET`, `SUPABASE_URL` a `SUPABASE_SERVICE_ROLE_KEY`.
- `/pristup.html` přijímá heslo vlastníka nebo token v query `?token=...`, pokud je nastaven `SHARE_TOKEN`.
- `httpOnly` session cookie, serverová REST komunikace s databází; pro hosta se data omezují na 14 dní.
- Tabulky Supabase: `activities` (sloupce odpovídají typu Activity v `lib/core.ts`), `daily` (Daily), `athletes` (`id`,`name`), `plan` (Activity). Doporučujeme zakázat veřejný přístup k tabulkám a nastavit přísná RLS pravidla.
- V DEMO režimu je rozhraní veřejně dostupné **jen se syntetickými daty**.

## Stav implementace a omezení

Toto je **vývojový základ, nikoli přesná produkční kopie**. Obsahuje 9 záložek, filtry, grafy, metriky, ukázkové sportovce, detail, formulář zpětné vazby, poznámky, základní import CSV/XLS/XLSX, export plánu a základní výpočet TSS/IF. Není ověřeno sestavení ani end-to-end testy.

**Dosud nedokončeno:** OAuth Garmin/Oura/WHOOP/Stryd a jejich synchronizační pracovní úlohy, binární FIT parser, správné čtení různých verzí TrainingPeaks exportů, ukládání plánů jako samostatné entity, schvalování AI doporučení v databázi, robustní správa sdílených odkazů a jejich revokace, víceuživatelská autorizace trenéra, skutečné časové řady z FIT, serverová deduplikace importu, osobní výkonnostní model FTP/CP a komplexní heat adaptace. Některé sekce jsou zjednodušené. Přepínač sportovce v DEMO nefiltruje samostatné datasety. Žádný živý API přístup nelze slíbit bez oprávnění poskytovatele.

Pro bezpečné produkční nasazení je potřeba doplnit serverové validace a per-athlete autorizaci, bezpečné sdílené tokeny uložené hashovaně, auditní log, rate limiting, CSRF ochranu, správu životního cyklu OAuth tokenů a testy.

**Pozor:** tlačítka „Připojit“ jsou zatím informativní, nikoli funkční OAuth flow. Tlačítko Aktualizovat obnoví data z databáze, ale nestahuje je z API poskytovatelů.
