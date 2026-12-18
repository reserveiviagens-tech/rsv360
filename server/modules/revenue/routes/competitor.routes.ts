import { Router, type Response } from 'express';
import { ZodError } from 'zod';
import { competitorService } from '../services';
import {
  CompetitorBulkSchema,
  CompetitorRateCreateSchema,
  CompetitorRateUpdateSchema,
  parsePositiveIntId,
} from '../schemas/revenue-write.schema';
import { badRequest as badRequestShared } from '../../../lib/bad-request';

const router = Router();

function badRequest(res: import('express').Response, error: unknown) {
  return badRequestShared(res, error, { successEnvelope: true });
}

router.get('/', async (req, res) => {
  const data = await competitorService.listCompetitorRates({
    competitor_name: req.query.competitor_name as string | undefined,
    date: req.query.date as string | undefined,
    source: req.query.source as string | undefined,
    property_id: Number((req as { propertyId?: unknown }).propertyId),
  });
  res.json({ success: true, data });
});

router.post('/', async (req, res) => {
  try {
    const body = CompetitorRateCreateSchema.parse(req.body);
    const data = await competitorService.createCompetitorRate(body);
    res.status(201).json({ success: true, data });
  } catch (error) {
    return badRequest(res, error);
  }
});

router.post('/bulk', async (req, res) => {
  try {
    const body = CompetitorBulkSchema.parse(req.body);
    const data = await competitorService.bulkImport(
      body.entries,
      Number((req as { propertyId?: unknown }).propertyId),
    );
    res.json({ success: true, data });
  } catch (error) {
    return badRequest(res, error);
  }
});

// Static paths before /:id
router.get('/comparison', async (req, res) => {
  const data = await competitorService.getComparisonReport(
    String(req.query.start || req.query.startDate || ''),
    String(req.query.end || req.query.endDate || ''),
    req.query.roomTypeId ? Number(req.query.roomTypeId) : 1,
    Number((req as { propertyId?: unknown }).propertyId),
  );
  res.json({ success: true, data });
});

router.get('/summary', async (req, res) => {
  res.json({
    success: true,
    data: await competitorService.getCompetitorSummary(Number((req as { propertyId?: unknown }).propertyId)),
  });
});

router.get('/:id', async (req, res) => {
  try {
    const id = parsePositiveIntId(req.params.id);
    const item = await competitorService.getCompetitorRateById(
      id,
      Number((req as { propertyId?: unknown }).propertyId),
    );
    if (!item) return res.status(404).json({ success: false, error: 'Rate not found' });
    res.json({ success: true, data: item });
  } catch (error) {
    return badRequest(res, error);
  }
});

router.put('/:id', async (req, res) => {
  try {
    const id = parsePositiveIntId(req.params.id);
    const body = CompetitorRateUpdateSchema.parse(req.body);
    const item = await competitorService.updateCompetitorRate(
      id,
      body,
      Number((req as { propertyId?: unknown }).propertyId),
    );
    if (!item) return res.status(404).json({ success: false, error: 'Rate not found' });
    res.json({ success: true, data: item });
  } catch (error) {
    return badRequest(res, error);
  }
});

/** SKIP body: delete has no req.body mass-assignment surface. */
router.delete('/:id', async (req, res) => {
  try {
    const id = parsePositiveIntId(req.params.id);
    const deleted = await competitorService.deleteCompetitorRate(
      id,
      Number((req as { propertyId?: unknown }).propertyId),
    );
    if (!deleted) return res.status(404).json({ success: false, error: 'Rate not found' });
    res.json({ success: true });
  } catch (error) {
    return badRequest(res, error);
  }
});

export default router;
