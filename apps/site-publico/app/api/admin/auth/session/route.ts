import { NextRequest, NextResponse } from 'next/server'
import { verifyCurrentAdminSession } from '@/lib/admin-session'

export async function GET(request: NextRequest) {
  const token = request.cookies.get('admin_token')?.value
  const payload = await verifyCurrentAdminSession(token)

  if (!payload) {
    return NextResponse.json({ authenticated: false }, { status: 401 })
  }

  return NextResponse.json({
    authenticated: true,
    role: payload.role,
    sub: payload.sub,
  })
}
