import type { NextRequest } from 'next/server';
import { handleAdminMfaEnrollment } from '@/lib/admin-mfa-enrollment';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  return handleAdminMfaEnrollment(request, 'verify');
}
