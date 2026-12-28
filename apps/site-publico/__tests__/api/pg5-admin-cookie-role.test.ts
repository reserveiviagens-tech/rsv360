/**
 * @jest-environment node
 */
import { NextRequest } from 'next/server'
import { POST as login } from '@/app/api/admin/auth/login/route'
import { POST as verify } from '@/app/api/admin/auth/2fa/route'

jest.mock('@/lib/admin-token', () => ({
  getAdminTokenMaxAgeSeconds: () => 3600,
  signAdminToken: jest.fn(async (payload: { role: string }) => `synthetic-${payload.role}`),
}))

describe('administrative session role checks', () => {
  const originalEnv = { ...process.env }
  const originalFetch = global.fetch
  let sequence = 0

  beforeEach(() => {
    process.env.AUTH_MFA_ENFORCE = 'true'
    process.env.AUTH_LOGIN_PROTECTION_ENABLED = 'false'
  })

  afterEach(() => {
    process.env = { ...originalEnv }
    global.fetch = originalFetch
  })

  function mockUpstream(role?: string) {
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        data: { user: { id: 42, email: 'person@example.test', role } },
      }),
    })) as unknown as typeof fetch
  }

  async function call(endpoint: 'login' | '2fa') {
    sequence += 1
    const body =
      endpoint === 'login'
        ? { email: 'person@example.test', password: 'synthetic-password' }
        : { temp_token: 'synthetic-temp', code: '123456' }
    const request = new NextRequest(`http://localhost/api/admin/auth/${endpoint}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': `192.0.2.${sequence}` },
      body: JSON.stringify(body),
    })
    return endpoint === 'login' ? login(request) : verify(request)
  }

  describe.each(['login', '2fa'] as const)('%s', (endpoint) => {
    it.each(['admin', 'manager'])('issues a session for %s', async (role) => {
      mockUpstream(role)
      const response = await call(endpoint)
      expect(response.status).toBe(200)
      expect(response.cookies.get('admin_token')?.value).toBe(`synthetic-${role}`)
    })

    it.each(['user', 'customer', undefined])('denies a session for role %s', async (role) => {
      mockUpstream(role)
      const response = await call(endpoint)
      expect(response.status).toBe(403)
      expect(response.cookies.get('admin_token')).toBeUndefined()
      expect(await response.json()).toEqual({ success: false, error: 'Acesso negado.' })
    })
  })

  it('preserves login with the configured administrative password', async () => {
    process.env.AUTH_MFA_ENFORCE = 'false'
    process.env.ADMIN_LOGIN_PASSWORD = 'synthetic-password'
    const response = await call('login')
    expect(response.status).toBe(200)
    expect(response.cookies.get('admin_token')?.value).toBe('synthetic-admin')
  })
})
