/**
 * API CRUD configuração Split Marketplace
 * GET: listar recebedores e regras
 * POST: criar recebedor ou atualizar regra
 * Issue #33 — Padronizado com envelope canônico { data, error, meta }
 */

import { NextRequest } from 'next/server';
import { advancedAuthMiddleware } from '@/lib/advanced-auth';
import { jsonInternalErrorEnvelope } from '@/lib/api-error';
import { apiSuccess, apiError } from '@/lib/api-envelope';
import {
  listReceivers,
  createReceiver,
  updateReceiver,
  getSplitRules,
  updateSplitRule,
} from '@/lib/marketplace-split/marketplace-split-service';

export async function GET(request: NextRequest) {
  try {
    const { user, error } = await advancedAuthMiddleware(request);
    if (error || !user) {
      return apiError(error || 'Não autenticado', 401);
    }

    const { searchParams } = new URL(request.url);
    const rawType = searchParams.get('type');
    const safeType = rawType && /^[a-zA-Z0-9_-]{1,64}$/.test(rawType) ? rawType : undefined;
    const rawPropId = searchParams.get('property_id');
    const safePropertyId = rawPropId && /^\d{1,10}$/.test(rawPropId) ? parseInt(rawPropId, 10) : undefined;
    const rawStatus = searchParams.get('status');
    const safeStatus = rawStatus && /^[a-zA-Z0-9_-]{1,32}$/.test(rawStatus) ? rawStatus : undefined;

    const [receivers, rules] = await Promise.all([
      listReceivers({
        type: safeType,
        property_id: safePropertyId,
        status: safeStatus,
      }),
      getSplitRules(),
    ]);

    return apiSuccess({ receivers, rules });
  } catch (err: unknown) {
    console.error('[split-marketplace/config] GET error:', err);
    return jsonInternalErrorEnvelope(err, 'split-marketplace/config_get');
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user, error } = await advancedAuthMiddleware(request);
    if (error || !user) {
      return apiError(error || 'Não autenticado', 401);
    }

    const body = await request.json();
    const { action } = body;

    if (action === 'create_receiver') {
      const { type, name, document, bank_account, default_split_pct, property_id, external_id } =
        body;
      if (!type) {
        return apiError('type é obrigatório', 400);
      }
      const receiver = await createReceiver({
        type,
        name,
        document,
        bank_account,
        default_split_pct,
        property_id,
        external_id,
      });
      return apiSuccess(receiver, undefined, { status: 201 });
    }

    if (action === 'update_receiver') {
      const { id, name, document, bank_account, default_split_pct, status } = body;
      if (!id) {
        return apiError('id é obrigatório', 400);
      }
      const receiver = await updateReceiver(id, {
        name,
        document,
        bank_account,
        default_split_pct,
        status,
      });
      if (!receiver) {
        return apiError('Recebedor não encontrado', 404);
      }
      return apiSuccess(receiver);
    }

    if (action === 'update_rule') {
      const { id, platform_pct, partner_pct } = body;
      if (!id || platform_pct == null || partner_pct == null) {
        return apiError('id, platform_pct e partner_pct são obrigatórios', 400);
      }
      const rule = await updateSplitRule(id, { platform_pct, partner_pct });
      if (!rule) {
        return apiError('Regra não encontrada', 404);
      }
      return apiSuccess(rule);
    }

    return apiError(
      'action inválida. Use create_receiver, update_receiver ou update_rule',
      400,
    );
  } catch (err: unknown) {
    console.error('[split-marketplace/config] POST error:', err);
    return jsonInternalErrorEnvelope(err, 'split-marketplace/config_post');
  }
}
