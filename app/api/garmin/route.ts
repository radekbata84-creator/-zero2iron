
// Uložte jako app/api/garmin/route.ts
import { NextResponse } from 'next/server';
import { session } from '../../../lib/server';

export const dynamic = 'force-dynamic';
const HOST = 'https://personal.connectapi.garmin.com';

export async function GET() {
  const role = await session();
  if (role !== 'owner') return NextResponse.json({ error: 'Přístup pouze pro vlastníka.' }, { status: 403 });
  const key = process.env.GARMIN_PERSONAL_API_KEY;
  if (!key) return NextResponse.json({ error: 'Garmin API klíč není nastaven na serveru.' }, { status: 503 });
  try {
    const tokenResponse = await fetch(`${HOST}/personalapitoken-service/personal-api/personal-api-key/token`, {
      method: 'POST', headers: { Authorization: `ApiKey ${key}` }, cache: 'no-store'
    });
    if (!tokenResponse.ok) return NextResponse.json({ error: `Garmin odmítl klíč (HTTP ${tokenResponse.status}).` }, { status: 502 });
    const tokenData = await tokenResponse.json();
    const token = tokenData.access_token ?? tokenData.accessToken;
    if (typeof token !== 'string') return NextResponse.json({ error: 'Garmin nevrátil očekávaný přístupový token.' }, { status: 502 });
    const activitiesResponse = await fetch(`${HOST}/activitylist-service/activities/search/activities?start=0&limit=20`, {
      headers: { Authorization: `Bearer ${token}` }, cache: 'no-store'
    });
    if (!activitiesResponse.ok) return NextResponse.json({ error: `Aktivity nelze načíst (HTTP ${activitiesResponse.status}).` }, { status: 502 });
    const activities = await activitiesResponse.json();
    return NextResponse.json({ source: 'Garmin Personal API', activities }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Spojení s Garminem selhalo.' }, { status: 502 });
  }
}
