type Data = Record<string, unknown>;

function isRecord(value: unknown): value is Data {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function safeChallenge(value: unknown, data: Data): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const internalValues = [data.access_token, data.refresh_token, data.accessToken, data.refreshToken];
  if (internalValues.some((item) => item === value)) return null;
  return value;
}

/** Build the only MFA challenge data that the administrative browser interface needs. */
export function adminMfaChallengeResponse(value: unknown): Data | null {
  if (!isRecord(value)) return null;
  const expires =
    typeof value.expires_in === 'number' && Number.isFinite(value.expires_in) && value.expires_in > 0
      ? { expires_in: value.expires_in }
      : {};

  if (value.requires_mfa_enrollment) {
    const token = safeChallenge(value.enrollment_token, value);
    return token ? { requires_mfa_enrollment: true, enrollment_token: token, ...expires } : null;
  }
  if (value.requires_2fa) {
    const token = safeChallenge(value.temp_token, value);
    return token ? { requires_2fa: true, temp_token: token, ...expires } : null;
  }
  return null;
}

export function adminLoginErrorMessage(status: number): string {
  switch (status) {
    case 400:
    case 401:
      return 'Credenciais inválidas.';
    case 403:
      return 'Acesso negado.';
    case 423:
      return 'Conta temporariamente bloqueada. Tente novamente mais tarde.';
    case 429:
      return 'Muitas tentativas. Tente novamente mais tarde.';
    default:
      return 'Falha no login admin.';
  }
}

export function adminTwoFactorErrorMessage(status: number): string {
  if (status === 429) return 'Muitas tentativas. Tente novamente mais tarde.';
  if (status >= 500) return 'Não foi possível validar o TOTP agora.';
  return 'Código inválido.';
}

/** Maps upstream HTTP status to a fail-closed admin login JSON response (MFA enforce proxy). */
export function mfaUpstreamLoginFailureResponse(
  upstreamStatus: number,
  protectionFailure:
    | { turnstileRequired?: boolean; blockedUntil?: Date | null }
    | undefined,
): { body: Data; status: number } | null {
  const httpStatus = upstreamStatus || 502;
  if (httpStatus >= 200 && httpStatus < 300) return null;
  const responseStatus = httpStatus >= 400 && httpStatus < 600 ? httpStatus : 502;
  const publicStatus = responseStatus === 401 ? 401 : responseStatus;
  return {
    status: publicStatus,
    body: {
      success: false,
      error: adminLoginErrorMessage(publicStatus === 401 ? 401 : publicStatus),
      turnstile_required: protectionFailure?.turnstileRequired || undefined,
      blocked_until: protectionFailure?.blockedUntil?.toISOString(),
    },
  };
}
