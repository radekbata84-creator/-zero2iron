import { NextRequest, NextResponse } from 'next/server';
import { session } from '../../../../lib/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const BASE = 'https://personal.connectapi.garmin.com';

function tokenFrom(text: string): string | null {
  const raw = text.trim();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const o = parsed as Record<string, unknown>;
      const t = o.access_token ?? o.accessToken;
      return typeof t === 'string' && t ? t : null;
    }
    if (typeof parsed === 'string') return /^[A-Za-z0-9._~+\/-]+={0,2}$/.test(parsed) ? parsed : null;
  } catch {
    return /^[A-Za-z0-9._~+\/-]+={0,2}$/.test(raw) ? raw : null;
  }
  return null;
}

export async function GET(request: NextRequest) {
  if (await session() !== 'owner') {
    return NextResponse.json({ error: 'Přístup pouze pro vlastníka.' }, { status: 401 });
  }
  const key = process.env.GARMIN_PERSONAL_API_KEY;
  if (!key) return NextResponse.json({ error: 'Chybí konfigurace Garmin API.' }, { status: 503 });
  const date = request.nextUrl.searchParams.get('date') || new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) {
    return NextResponse.json({ error: 'Datum musí být YYYY-MM-DD.' }, { status: 400 });
  }
  try {
    const auth = await fetch(`${BASE}/personalapitoken-service/personal-api/personal-api-key/token`, {
      method: 'POST', headers: { Authorization: `ApiKey ${key}` },
      cache: 'no-store', signal: AbortSignal.timeout(15000),
    });
    if (!auth.ok) return NextResponse.json({ error: 'Garmin token nebyl vydán.', status: auth.status }, { status: 502 });
    const token = tokenFrom(await auth.text());
    if (!token) return NextResponse.json({ error: 'Garmin token má neočekávaný formát.' }, { status: 502 });
    const upstream = await fetch(`${BASE}/sleep-service/sleep/dailySleep?date=${encodeURIComponent(date)}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      cache: 'no-store', signal: AbortSignal.timeout(15000),
    });
    if (!upstream.ok) return NextResponse.json({ error: 'Garmin spánek není dostupný.', status: upstream.status }, { status: 502 });
    let sleep: unknown;
    try { sleep = await upstream.json(); }
    catch { return NextResponse.json({ error: 'Garmin spánek nevrátil JSON.' }, { status: 502 }); }
    return NextResponse.json({ source: 'Garmin Personal API', date, sleep },
      { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error: unknown) {
    const name = error instanceof Error ? error.name : 'UnknownError';
    return NextResponse.json({ error: 'Spojení se službou Garmin selhalo.', type: name }, { status: 502 });
  }
}
