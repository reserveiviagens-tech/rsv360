import { z } from 'zod';

const refundPostDataSchema = z.object({
  refund_id: z.string().max(64),
  amount: z.number().finite().nonnegative().optional(),
});

export const refundPostSuccessSchema = z.object({
  success: z.literal(true),
  message: z.literal('Reembolso processado com sucesso'),
  data: refundPostDataSchema,
});

const refundHistoryRowSchema = z.object({
  id: z.string().max(64).optional(),
  amount: z.number().finite().nonnegative().optional(),
  status: z.string().max(48).optional(),
});

export const refundGetSuccessSchema = z.object({
  success: z.literal(true),
  data: z.array(refundHistoryRowSchema),
});

export function refundJsonResponse(payload: z.infer<typeof refundPostSuccessSchema>): Response {
  const safe = refundPostSuccessSchema.parse(payload);
  return new Response(JSON.stringify(safe), {
    status: 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

export function refundHistoryJsonResponse(
  payload: z.infer<typeof refundGetSuccessSchema>,
): Response {
  const safe = refundGetSuccessSchema.parse(payload);
  return new Response(JSON.stringify(safe), {
    status: 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}