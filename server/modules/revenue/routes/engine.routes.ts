import { Router, type Response } from 'express';
import { ZodError } from 'zod';
import type { PricingRule } from '../db/schema';
import { pricingEngineService } from '../services';
import {
  EngineCalculateSchema,
  EngineCalculateStaySchema,
  EngineOptimalSchema,
  EngineSimulateSchema,
} from '../schemas/revenue-write.schema';
import { badRequest as badRequestShared } from '../../../lib/bad-request';

const router = Router();

function badRequest(res: import('express').Response, error: unknown) {
  return badRequestShared(res, error, { successEnvelope: true });
}

function tenantPropertyId(req: { propertyId?: unknown }): number {
  return Number(req.propertyId);
}

router.post('/calculate', async (req, res) => {
  try {
    const { roomTypeId, date, property_id: _ignored, ...options } = EngineCalculateSchema.parse(req.body);
    const result = await pricingEngineService.calculateDynamicPrice(roomTypeId, date, {
      ...options,
      propertyId: tenantPropertyId(req),
    });
    res.json({ success: true, data: result });
  } catch (error) {
    return badRequest(res, error);
  }
});

router.post('/calculate-stay', async (req, res) => {
  try {
    const { roomTypeId, checkIn, checkOut, property_id: _ignored, ...options } = EngineCalculateStaySchema.parse(req.body);
    const result = await pricingEngineService.calculateStayPrice(roomTypeId, checkIn, checkOut, {
      ...options,
      propertyId: tenantPropertyId(req),
    });
    res.json({ success: true, data: result });
  } catch (error) {
    return badRequest(res, error);
  }
});

router.post('/optimal-price', async (req, res) => {
  try {
    const { roomTypeId, date } = EngineOptimalSchema.parse(req.body);
    const result = await pricingEngineService.getOptimalPrice(roomTypeId, date, tenantPropertyId(req));
    res.json({ success: true, data: result });
  } catch (error) {
    return badRequest(res, error);
  }
});

router.post('/simulate', async (req, res) => {
  try {
    const { roomTypeId, date, rules } = EngineSimulateSchema.parse(req.body);
    const result = await pricingEngineService.simulatePrice(
      roomTypeId,
      date,
      (rules || []) as PricingRule[],
      tenantPropertyId(req),
    );
    res.json({ success: true, data: result });
  } catch (error) {
    return badRequest(res, error);
  }
});

export default router;
