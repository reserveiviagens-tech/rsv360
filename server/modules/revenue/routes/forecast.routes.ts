import { Router, type Response } from 'express';
import { ZodError } from 'zod';
import { forecastService } from '../services';
import { DateRangeBodySchema } from '../schemas/revenue-write.schema';
import { badRequest as badRequestShared } from '../../../lib/bad-request';

const router = Router();

function badRequest(res: import('express').Response, error: unknown) {
  return badRequestShared(res, error, { successEnvelope: true });
}

function tenantPropertyId(req: { propertyId?: unknown }): number {
  return Number(req.propertyId);
}

router.get('/', async (req, res) => {
  const entries = await forecastService.getForecast(
    String(req.query.start || req.query.startDate || ''),
    String(req.query.end || req.query.endDate || ''),
    tenantPropertyId(req),
  );
  res.json({ success: true, data: entries });
});

router.post('/generate', async (req, res) => {
  try {
    const body = DateRangeBodySchema.parse(req.body);
    const result = await forecastService.generateForecast(
      String(body.startDate || body.start),
      String(body.endDate || body.end),
      tenantPropertyId(req),
    );
    res.json({ success: true, data: result });
  } catch (error) {
    return badRequest(res, error);
  }
});

router.get('/seasonality', async (req, res) => {
  res.json({ success: true, data: await forecastService.getSeasonalityFactors(tenantPropertyId(req)) });
});

router.get('/day-of-week', async (req, res) => {
  res.json({ success: true, data: await forecastService.getDayOfWeekFactors(tenantPropertyId(req)) });
});

router.get('/booking-pace', async (req, res) => {
  const targetDate = String(req.query.targetDate || req.query.date || '');
  res.json({ success: true, data: await forecastService.getBookingPace(targetDate, tenantPropertyId(req)) });
});

export default router;
