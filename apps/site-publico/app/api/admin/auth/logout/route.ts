import { NextResponse } from 'next/server'
import { clearAdminMfaEnrollmentCookie } from '@/lib/admin-mfa-enrollment'

export async function POST() {
  const response = NextResponse.json({ success: true }, { headers: { 'Cache-Control': 'no-store' } })
  clearAdminMfaEnrollmentCookie(response)
  response.cookies.set('admin_token', '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  })
  return response
}
