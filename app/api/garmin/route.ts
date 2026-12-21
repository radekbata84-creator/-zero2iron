import { NextResponse } from 'next/server';
import { session } from '../../../lib/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const HOST = 'https://personal.connectapi.garmin.com';

type Stage = 'configuration' | 'token_request' | 'token_parse' | 'activities_request' | 'activities_parse';

function failure(stage: Stage, detail: string, status = 502) {
  console.error('[Garmin diagnostic]', { stage, detail });
  return NextResponse.json({ error: 'Spojení s Garminem selhalo.', stage, detail }, { status });
}

export async function GET() {
  const current = await session();
  if (!current || current.role !== 'owner') {
    return NextResponse.json({ error: 'Přístup pouze pro vlastníka.' }, { status: 401 });
  }

  const key = process.env.GARMIN_PERSONAL_API_KEY;
  if (!key) return failure('configuration', 'Chybí GARMIN_PERSONAL_API_KEY.', 503);

  let stage: Stage = 'token_request';
  try {
    const tokenResponse = await fetch(
      `${HOST}/personalapitoken-service/personal-api/personal-api-key/token`,
      {
        method: 'POST',
        headers: { Authorization: `ApiKey ${key}`, Accept: 'application/json' },
        cache: 'no-store',
        signal: AbortSignal.timeout(15000),
      },
    );
    if (!tokenResponse.ok) {
      return failure(stage, `Token HTTP ${tokenResponse.status}`);
    }

    stage = 'token_parse';
    const tokenData: unknown = await tokenResponse.json();
    const tokenObject = tokenData && typeof tokenData === 'object'
      ? tokenData as Record<string, unknown> : {};
    const token = tokenObject.access_token ?? tokenObject.accessToken;
    if (typeof token !== 'string' || !token) {
      return failure(stage, 'Odpověď neobsahuje očekávaný token.');
    }

    stage = 'activities_request';
    const activitiesResponse = await fetch(
      `${HOST}/activitylist-service/activities/search/activities?start=0&limit=20`,
      {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        cache: 'no-store',
        signal: AbortSignal.timeout(15000),
      },
    );
    if (!activitiesResponse.ok) {
      return failure(stage, `Aktivity HTTP ${activitiesResponse.status}`);
    }

    stage = 'activities_parse';
    const activities: unknown = await activitiesResponse.json();
    return NextResponse.json({ source: 'Garmin Personal API', activities }, {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (error: unknown) {
    const errorName = error instanceof Error ? error.name : 'UnknownError';
    return failure(stage, `Technická chyba: ${errorName}`);
  }
}
