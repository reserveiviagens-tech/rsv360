/**
 * API sugestão de split (IA)
 * POST: obter sugestão de % baseada em histórico e/ou IA
 * PR-13b: sanitize free-form context before AI path
 * Issue #33 — Padronizado com envelope canônico { data, error, meta }
 */

import { NextRequest } from 'next/server';
import { advancedAuthMiddleware } from '@/lib/advanced-auth';
import { jsonInternalErrorEnvelope } from '@/lib/api-error';
import { apiSuccess, apiError } from '@/lib/api-envelope';
import { suggestSplit, suggestSplitWithAI } from '@/lib/marketplace-split/split-suggestion-service';
import type { ServiceType } from '@/lib/marketplace-split/types';
import { sanitizeSplitAiContext } from '@rsv360/shared';

const SERVICE_TYPES = new Set(['rent', 'ticket', 'package']);

export async function POST(request: NextRequest) {
  try {
    const { user, error } = await advancedAuthMiddleware(request);
    if (error || !user) {
      return apiError(error || 'Não autenticado', 401);
    }

    const body = await request.json();
    const { receiver_id, service_type = 'rent', use_ai, context } = body;

    const stRaw = typeof service_type === 'string' ? service_type : 'rent';
    if (!SERVICE_TYPES.has(stRaw)) {
      return apiError('service_type inválido', 400);
    }
    const st = stRaw as ServiceType;
    const receiverId = receiver_id ? parseInt(receiver_id, 10) : undefined;
    if (
      receiver_id !== undefined &&
      receiver_id !== null &&
      receiver_id !== '' &&
      !Number.isFinite(receiverId)
    ) {
      return apiError('receiver_id inválido', 400);
    }

    const safeContext = sanitizeSplitAiContext(context);
    const suggestion = use_ai
      ? await suggestSplitWithAI(receiverId, st, safeContext || undefined)
      : await suggestSplit(receiverId, st);

    return apiSuccess(suggestion);
  } catch (err: unknown) {
    console.error('[split-marketplace/suggest] POST error:', err);
    return jsonInternalErrorEnvelope(err, 'split-marketplace/suggest');
  }
}
