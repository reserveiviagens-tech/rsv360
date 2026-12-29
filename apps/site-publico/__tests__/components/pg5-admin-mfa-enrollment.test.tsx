/**
 * @jest-environment jsdom
 */
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import AdminLoginPage from '@/app/admin/login/page';
import AdminMfaEnrollPage from '@/app/admin/mfa-enroll/page';

const mockReplace = jest.fn();
let mockParams = new URLSearchParams();

jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mockReplace, push: jest.fn(), prefetch: jest.fn() }),
  useSearchParams: () => mockParams,
  usePathname: () => '/admin/login',
}));

const enrollment = 'synthetic-enrollment-token';
const fetchMock = jest.fn();

function json(body: unknown, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

beforeEach(() => {
  mockReplace.mockReset();
  mockParams = new URLSearchParams();
  fetchMock.mockReset();
  global.fetch = fetchMock;
  window.localStorage.clear();
  window.sessionStorage.clear();
});

afterEach(() => cleanup());

function submitLogin() {
  fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'person@example.test' } });
  fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'synthetic-password' } });
  fireEvent.click(screen.getByRole('button', { name: 'Entrar no painel admin' }));
}

describe('administrative MFA enrollment pages', () => {
  it('navigates to enrollment without putting a token in the URL', async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (url === '/api/admin/auth/session') return json({ authenticated: false }, 401);
      return json({ success: true, data: { requires_mfa_enrollment: true, expires_in: 3600 } });
    });
    render(<AdminLoginPage />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    submitLogin();
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/admin/mfa-enroll'));
  });

  it('does not forward an enrollment token received in the login response', async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (url === '/api/admin/auth/session') return json({ authenticated: false }, 401);
      return json({
        success: true,
        data: { requires_mfa_enrollment: true, enrollment_token: enrollment },
      });
    });
    render(<AdminLoginPage />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    submitLogin();
    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    for (const [destination] of mockReplace.mock.calls) {
      expect(String(destination)).not.toContain(enrollment);
    }
  });

  it('completes enrollment through the site server', async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (String(url).endsWith('/setup')) {
        return json({ success: true, data: { qr_code: 'data:image/png;base64,AAAA' } });
      }
      return json({ success: true, data: { backup_codes: ['synthetic-recovery-code'] } });
    });
    render(<AdminMfaEnrollPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Gerar QR' }));
    await screen.findByAltText(/QR Code TOTP/);

    fireEvent.change(screen.getByLabelText('Código do autenticador'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar e ativar' }));
    await screen.findByText(/Recovery codes/);

    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      '/api/admin/auth/mfa-enroll/setup',
      '/api/admin/auth/mfa-enroll/verify',
    ]);
    for (const [, init] of fetchMock.mock.calls) {
      expect(init.method).toBe('POST');
      expect(init.credentials).toBe('same-origin');
      expect(JSON.stringify(init.headers)).not.toMatch(/authorization/i);
    }
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ code: '123456' });
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);

    fireEvent.click(screen.getByRole('button', { name: /Concluir/ }));
    expect(mockReplace).toHaveBeenCalledWith('/admin/login');
  });

  it('ignores a legacy token in the URL and shows the server error', async () => {
    mockParams = new URLSearchParams({ token: enrollment });
    fetchMock.mockResolvedValue(
      json({ success: false, error: 'Cadastro MFA indisponível ou expirado. Faça login novamente.' }, 401),
    );
    render(<AdminMfaEnrollPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Gerar QR' }));
    await screen.findByRole('alert');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/admin/auth/mfa-enroll/setup');
    expect(JSON.stringify(fetchMock.mock.calls)).not.toContain(enrollment);
  });
});
