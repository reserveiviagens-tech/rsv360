/** Mensagem segura para logs (CodeQL log-injection). */
export function safeLogMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.name.slice(0, 64).replace(/[\r\n\u2028\u2029]/g, ' ');
  }
  return 'unknown_error';
}

/** ID de pagamento/webhook truncado e sem quebras de linha. */
export function safeIdForLog(id: unknown): string {
  return String(id ?? '')
    .replace(/[\r\n\u2028\u2029]/g, '')
    .replace(/[^\w.-]/g, '')
    .slice(0, 64);
}

export function safeRefundReasonForLog(reason: unknown): string {
  if (typeof reason !== 'string') return 'unspecified';
  return reason.replace(/[\r\n\u2028\u2029]/g, ' ').slice(0, 120);
}