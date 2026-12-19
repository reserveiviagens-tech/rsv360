import { Router, type Response } from 'express';
import { ZodError } from 'zod';
import { guestProfileService } from '../services';
import {
  GuestBlacklistSchema,
  GuestMergeSchema,
  GuestProfileCreateSchema,
  GuestProfileUpdateSchema,
  GuestVipSchema,
  parsePositiveIntId,
} from '../schemas/crm-write.schema';
import { badRequest as badRequestShared } from '../../../lib/bad-request';

const router = Router();

function badRequest(res: import('express').Response, error: unknown) {
  return badRequestShared(res, error, { successEnvelope: true });
}

function tenantPropertyId(req: { propertyId?: unknown }): number {
  return Number(req.propertyId);
}

function notFound(res: Response) {
  return res.status(404).json({ success: false, error: 'Perfil não encontrado' });
}

router.get('/', async (req, res) => {
  const page = req.query.page ? Number(req.query.page) : 1;
  const limit = req.query.limit ? Number(req.query.limit) : 20;
  res.json({
    success: true,
    data: await guestProfileService.list({ ...req.query, property_id: tenantPropertyId(req) }, page, limit),
  });
});

router.get('/search', async (req, res) => {
  res.json({
    success: true,
    data: await guestProfileService.search(
      String(req.query.q || ''),
      req.query.limit ? Number(req.query.limit) : 20,
      tenantPropertyId(req),
    ),
  });
});

router.post('/merge', async (req, res) => {
  try {
    const { keepId, mergeId } = GuestMergeSchema.parse(req.body);
    const result = await guestProfileService.mergeProfiles(keepId, mergeId, tenantPropertyId(req));
    if (!result) return notFound(res);
    res.json({ success: true, data: result });
  } catch (error) {
    return badRequest(res, error);
  }
});

router.post('/lifecycle/refresh', async (req, res) => {
  res.json({ success: true, data: await guestProfileService.refreshAllLifecycles(tenantPropertyId(req)) });
});

router.post('/', async (req, res) => {
  try {
    const body = GuestProfileCreateSchema.parse(req.body);
    const profile = await guestProfileService.create(body);
    res.status(201).json({ success: true, data: profile });
  } catch (error) {
    return badRequest(res, error);
  }
});

router.get('/:id/timeline', async (req, res) => {
  try {
    const id = parsePositiveIntId(req.params.id);
    const timeline = await guestProfileService.getTimeline(id, tenantPropertyId(req));
    if (!timeline) return notFound(res);
    res.json({ success: true, data: timeline });
  } catch (error) {
    return badRequest(res, error);
  }
});

router.get('/:id', async (req, res) => {
  try {
    const id = parsePositiveIntId(req.params.id);
    const profile = await guestProfileService.get(id, tenantPropertyId(req));
    if (!profile) return notFound(res);
    res.json({ success: true, data: profile });
  } catch (error) {
    return badRequest(res, error);
  }
});

router.put('/:id', async (req, res) => {
  try {
    const id = parsePositiveIntId(req.params.id);
    const body = GuestProfileUpdateSchema.parse(req.body);
    const profile = await guestProfileService.update(id, body, tenantPropertyId(req));
    if (!profile) return notFound(res);
    res.json({ success: true, data: profile });
  } catch (error) {
    return badRequest(res, error);
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const id = parsePositiveIntId(req.params.id);
    const deleted = await guestProfileService.delete(id, tenantPropertyId(req));
    if (!deleted) return notFound(res);
    res.json({ success: true, deleted: true });
  } catch (error) {
    return badRequest(res, error);
  }
});

router.put('/:id/vip', async (req, res) => {
  try {
    const id = parsePositiveIntId(req.params.id);
    const body = GuestVipSchema.parse(req.body ?? {});
    const profile = await guestProfileService.update(id, { is_vip: Boolean(body.is_vip ?? true) }, tenantPropertyId(req));
    if (!profile) return notFound(res);
    res.json({ success: true, data: profile });
  } catch (error) {
    return badRequest(res, error);
  }
});

router.put('/:id/blacklist', async (req, res) => {
  try {
    const id = parsePositiveIntId(req.params.id);
    const body = GuestBlacklistSchema.parse(req.body ?? {});
    const profile = await guestProfileService.update(id, {
      is_blacklisted: Boolean(body.is_blacklisted ?? true),
      blacklist_reason: body.blacklist_reason || body.reason,
    }, tenantPropertyId(req));
    if (!profile) return notFound(res);
    res.json({ success: true, data: profile });
  } catch (error) {
    return badRequest(res, error);
  }
});

router.post('/:id/lifecycle', async (req, res) => {
  try {
    const id = parsePositiveIntId(req.params.id);
    const stage = await guestProfileService.updateLifecycle(id, tenantPropertyId(req));
    if (!stage) return notFound(res);
    res.json({ success: true, data: stage });
  } catch (error) {
    return badRequest(res, error);
  }
});

export default router;
