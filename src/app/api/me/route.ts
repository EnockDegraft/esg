import { NextResponse } from 'next/server';
import { apiUser } from '@/server/auth/current-user';

export async function GET() {
  const auth = await apiUser();
  if (auth.response) return auth.response;
  return NextResponse.json({ user: auth.user });
}
