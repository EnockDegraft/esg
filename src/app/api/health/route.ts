import { NextResponse } from 'next/server';
import { query } from '@/server/db';

export const dynamic = 'force-dynamic';

/** Unauthenticated liveness check for monitoring. Reveals nothing beyond up/down. */
export async function GET() {
  try {
    await query('SELECT 1');
    return NextResponse.json({ status: 'ok', db: 'ok' });
  } catch {
    return NextResponse.json({ status: 'degraded', db: 'unreachable' }, { status: 503 });
  }
}
