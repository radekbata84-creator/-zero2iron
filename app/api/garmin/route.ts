import { NextResponse } from 'next/server';
import { session } from '../../../lib/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const BASE = 'https://personal.connectapi.garmin.com';
type Stage = 'configuration' | 'token_request' | 'token_parse' | 'activities_request' | 'activities_parse';

function fail(stage: Stage, detail: string, meta: Record<string, string> = {}, status = 502) {
  // Never log response bodies, keys, tokens, or authorization headers.
  console.error('[Garmin diagnostic]', { stage, detail, ...meta });
  return NextResponse.json({ error: 'Spojení s Garminem selhalo.', stage, detail, ...meta },
    { status, headers: { 'Cache-Control': 'no-store' } });
}

function extractToken(body: string): string | null {
  const trimmed = body.trim();
  if (!trimmed) return null;
  // Some services return JSON even when Content-Type is text/plain.
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const record = parsed as Record<string, unknown>;
      const value = record.access_token ?? record.accessToken;
      return typeof value === 'string' && value.length > 0 ? value : null;
    }
    if (typeof parsed === 'string') return /^[A-Za-z0-9._~+\/-]+={0,2}$/.test(parsed) ? parsed : null;
    return null;
  } catch {
    // Accept a single token-like line only; never accept HTML, error messages or multi-line text.
    return /^[A-Za-z0-9._~+\/-]+={0,2}$/.test(trimmed) ? trimmed : null;
  }
}

export async function GET() {
  const current = await session();
  if (current !== 'owner') {
    return NextResponse.json({ error: 'Přístup pouze pro vlastníka.' }, { status: 401 });
  }
  const key = process.env.GARMIN_PERSONAL_API_KEY;
  if (!key) return fail('configuration', 'Chybí GARMIN_PERSONAL_API_KEY.', {}, 503);

  let stage: Stage = 'token_request';
  try {
    const response = await fetch(`${BASE}/personalapitoken-service/personal-api/personal-api-key/token`, {
      method: 'POST', headers: { Authorization: `ApiKey ${key}` },
      cache: 'no-store', signal: AbortSignal.timeout(15000),
    });
    const contentType = (response.headers.get('content-type') || 'neuvedeno').slice(0, 80);
    if (!response.ok) return fail(stage, `Token HTTP ${response.status}`, { contentType });

    stage = 'token_parse';
    const body = await response.text();
    const token = extractToken(body);
    if (!token) {
      return fail(stage, 'HTTP 200, ale odpověď není rozpoznaný token.', { contentType, format: 'nerozpoznaný' });
    }

    stage = 'activities_request';
    const activitiesResponse = await fetch(`${BASE}/activitylist-service/activities/search/activities?start=0&limit=20`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      cache: 'no-store', signal: AbortSignal.timeout(15000),
    });
    if (!activitiesResponse.ok) return fail(stage, `Aktivity HTTP ${activitiesResponse.status}`);

    stage = 'activities_parse';
    let activities: unknown;
    try { activities = await activitiesResponse.json(); }
    catch { return fail(stage, 'Odpověď aktivit není platný JSON.'); }
    return NextResponse.json({ source: 'Garmin Personal API', activities },
      { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error: unknown) {
    return fail(stage, `Technická chyba: ${error instanceof Error ? error.name : 'UnknownError'}`);
  }
}
