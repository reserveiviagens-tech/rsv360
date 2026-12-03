/**
 * Hotel Engine Routes — Onda 5
 * Rotas da API de Hotéis e Parcerias Comerciais
 * Respostas no envelope canônico { success, data, error, meta }
 */

import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { hotelEngineService } from '../services/hotel-engine.service';
import { publicLimiter } from '../../../middleware/public-limiter';
import { createApiEnvelope } from '@rsv360/shared';

const router = Router();

const listHotelsQuerySchema = z.object({
  cidade: z.string().optional(),
  status: z.string().optional(),
  search: z.string().optional(),
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().positive().max(100).optional().default(20),
  latitude: z.coerce.number().optional(),
  longitude: z.coerce.number().optional(),
  radiusKm: z.coerce.number().positive().optional(),
});

const quoteBodySchema = z.object({
  hotelIdentifier: z.string().min(1),
  acomodacaoId: z.number().int().positive().optional(),
  checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato de checkIn deve ser YYYY-MM-DD'),
  checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato de checkOut deve ser YYYY-MM-DD'),
  hospedes: z.number().int().positive().optional().default(2),
  tPay: z.string().optional(),
});

function sendEnvelope<T>(res: Response, data: T | null, error: string | null = null, status: number = 200) {
  const envelope = createApiEnvelope(data, error);
  return res.status(status).json(envelope);
}

/**
 * GET /api/v1/hotels
 * Catálogo público de hotéis com filtros e termos comerciais de parceiros
 */
router.get('/', publicLimiter, async (req: Request, res: Response) => {
  try {
    const parsed = listHotelsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return sendEnvelope(res, null, 'Parâmetros de busca inválidos', 400);
    }

    const result = await hotelEngineService.listHotelsCatalog(parsed.data);
    return sendEnvelope(res, result, null, 200);
  } catch (err: unknown) {
    console.error('[hotel-engine] GET / error:', err);
    return sendEnvelope(res, null, 'Erro interno ao consultar catálogo de hotéis', 500);
  }
});

/**
 * POST /api/v1/hotels/quote
 * Cotação de estadia com cálculo de tarifa e split do parceiro comercial
 */
router.post('/quote', publicLimiter, async (req: Request, res: Response) => {
  try {
    const parsed = quoteBodySchema.safeParse(req.body);
    if (!parsed.success) {
      const msg = parsed.error.issues.map((i) => i.message).join(', ');
      return sendEnvelope(res, null, msg, 400);
    }

    const quote = await hotelEngineService.calculateBookingQuote(parsed.data);
    return sendEnvelope(res, quote, null, 200);
  } catch (err: unknown) {
    const message = (err as Error).message || 'Erro ao calcular cotação de hotel';
    const status = message.includes('não encontrado') ? 404 : 500;
    return sendEnvelope(res, null, message, status);
  }
});

/**
 * GET /api/v1/hotels/:identifier
 * Detalhes do hotel por ID, hotelId ou slug
 */
router.get('/:identifier', publicLimiter, async (req: Request, res: Response) => {
  try {
    const rawIdentifier = req.params.identifier;
    const identifier = Array.isArray(rawIdentifier) ? rawIdentifier[0] : rawIdentifier;
    if (!identifier) {
      return sendEnvelope(res, null, 'Identificador de hotel obrigatório', 400);
    }

    const tPay = typeof req.query.tPay === 'string' ? req.query.tPay : undefined;
    const result = await hotelEngineService.getHotelDetails(identifier, tPay);

    if (!result) {
      return sendEnvelope(res, null, 'Hotel não encontrado', 404);
    }

    return sendEnvelope(res, result, null, 200);
  } catch (err: unknown) {
    console.error('[hotel-engine] GET /:identifier error:', err);
    return sendEnvelope(res, null, 'Erro interno ao consultar detalhes do hotel', 500);
  }
});

export default router;
export { router as hotelEngineRouter };
