import { NextResponse } from 'next/server';
import { session } from '../../../lib/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BASE = 'https://personal.connectapi.garmin.com';
type Stage = 'configuration' | 'token_request' | 'token_parse' | 'activities_request' | 'activities_parse';

// Only fixed, non-sensitive diagnostic fields are recorded. Never log headers, bodies, keys or tokens.
function fail(stage: Stage, detail: string, status = 502, meta?: Record<string, string>) {
  console.error('[Garmin diagnostic]', { stage, detail, ...meta });
  return NextResponse.json({ error: 'Spojení s Garminem selhalo.', stage, detail, ...(meta || {}) },
    { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function GET() {
  // Preserve the existing owner's login gate. In this project session() returns a string.
  const current = await session();
  if (current !== 'owner') {
    return NextResponse.json({ error: 'Přístup pouze pro vlastníka.' }, { status: 401 });
  }

  const key = process.env.GARMIN_PERSONAL_API_KEY;
  if (!key) return fail('configuration', 'Chybí GARMIN_PERSONAL_API_KEY.', 503);

  let stage: Stage = 'token_request';
  try {
    const tokenResponse = await fetch(`${BASE}/personalapitoken-service/personal-api/personal-api-key/token`, {
      method: 'POST',
      headers: { Authorization: `ApiKey ${key}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    });

    if (!tokenResponse.ok) {
      // Safe response metadata only. Response body may contain sensitive information, so never read/log it.
      const contentType = tokenResponse.headers.get('content-type') || 'neuvedeno';
      const requestId = tokenResponse.headers.get('x-request-id') || tokenResponse.headers.get('x-correlation-id');
      const meta: Record<string, string> = {
        contentType: contentType.slice(0, 80),
        ...(requestId ? { requestId: requestId.slice(0, 100) } : {}),
      };
      return fail(stage, `Token HTTP ${tokenResponse.status}`, 502, meta);
    }

    stage = 'token_parse';
    const data: unknown = await tokenResponse.json();
    const obj = data && typeof data === 'object' ? data as Record<string, unknown> : {};
    const token = obj.access_token ?? obj.accessToken;
    if (typeof token !== 'string' || !token) {
      return fail(stage, 'Odpověď neobsahuje očekávaný token.');
    }

    stage = 'activities_request';
    const response = await fetch(`${BASE}/activitylist-service/activities/search/activities?start=0&limit=20`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) return fail(stage, `Aktivity HTTP ${response.status}`);

    stage = 'activities_parse';
    const activities: unknown = await response.json();
    return NextResponse.json({ source: 'Garmin Personal API', activities },
      { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error: unknown) {
    const name = error instanceof Error ? error.name : 'UnknownError';
    return fail(stage, `Technická chyba: ${name}`);
  }
}
