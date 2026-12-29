/** Enrollment tokens are restricted to the backend MFA enrollment endpoints. */
export function isMfaEnrollmentToken(payload: unknown): boolean {
  return (
    typeof payload === 'object' &&
    payload !== null &&
    (payload as { purpose?: unknown }).purpose === 'mfa_enrollment'
  );
}

export function assertNotMfaEnrollmentToken(payload: unknown): void {
  if (isMfaEnrollmentToken(payload)) {
    const error = new Error('Invalid token');
    error.name = 'JsonWebTokenError';
    throw error;
  }
}
