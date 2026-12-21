import { NextResponse } from 'next/server';
import { session } from '../../../lib/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const BASE = 'https://personal.connectapi.garmin.com';
type Stage = 'configuration' | 'token_request' | 'token_parse' | 'activities_request' | 'activities_parse';

function fail(stage: Stage, detail: string, meta: Record<string, string> = {}, status = 502) {
  // Do not log response bodies, request headers, keys, or tokens.
  console.error('[Garmin diagnostic]', { stage, detail, ...meta });
  return NextResponse.json({ error: 'Spojení s Garminem selhalo.', stage, detail, ...meta },
    { status, headers: { 'Cache-Control': 'no-store' } });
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
    const contentLength = response.headers.get('content-length') || 'neuvedeno';
    const meta = { contentType, contentLength: /^\d+$/.test(contentLength) ? contentLength : 'neuvedeno' };
    if (!response.ok) return fail(stage, `Token HTTP ${response.status}`, meta);

    stage = 'token_parse';
    // Never expose or log token response body, even if it is invalid JSON.
    let data: unknown;
    try {
      data = await response.json();
    } catch {
      return fail(stage, 'Token HTTP 200, ale odpověď není platný JSON.', meta);
    }
    const obj = data && typeof data === 'object' ? data as Record<string, unknown> : {};
    const token = obj.access_token ?? obj.accessToken;
    if (typeof token !== 'string' || !token) {
      return fail(stage, 'JSON neobsahuje očekávaný přístupový token.', meta);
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
