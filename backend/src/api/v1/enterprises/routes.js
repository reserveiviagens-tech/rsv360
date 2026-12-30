const express = require('express');
const {
  resolveBearerUser,
  canInviteEnterpriseMembers,
  canManageEnterpriseMembers,
} = require('../tenancy/staff-membership-auth');
const members = require('./members.service');

const router = express.Router();

router.get('/:enterpriseId/members', async (req, res) => {
  try {
    const user = await resolveBearerUser(req);
    if (!user) {
      return res.status(401).json({ error: 'unauthorized' });
    }

    const parsed = members.parseEnterpriseParam(req.params.enterpriseId);
    if (!parsed.ok) {
      return res.status(400).json({ error: 'invalid_enterprise_id' });
    }

    if (!(await canManageEnterpriseMembers(user, parsed.enterprisePk))) {
      return res.status(403).json({ error: 'forbidden' });
    }

    const rows = await members.listMembers(parsed.enterprisePk);
    return res.json({ enterpriseId: parsed.canonical, members: rows });
  } catch (err) {
    console.error('[enterprises/members GET]', err.message);
    return res.status(500).json({ error: 'internal_error' });
  }
});

router.post('/:enterpriseId/members', async (req, res) => {
  try {
    const user = await resolveBearerUser(req);
    if (!user) {
      return res.status(401).json({ error: 'unauthorized' });
    }

    const parsed = members.parseEnterpriseParam(req.params.enterpriseId);
    if (!parsed.ok) {
      return res.status(400).json({ error: 'invalid_enterprise_id' });
    }

    if (!(await canInviteEnterpriseMembers(user))) {
      return res.status(403).json({ error: 'forbidden' });
    }

    const result = await members.addMember(parsed.enterprisePk, req.body || {});
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error, details: result.details });
    }
    return res.status(result.status).json(result.member);
  } catch (err) {
    console.error('[enterprises/members POST]', err.message);
    return res.status(500).json({ error: 'internal_error' });
  }
});

router.patch('/:enterpriseId/members/:userId', async (req, res) => {
  try {
    const user = await resolveBearerUser(req);
    if (!user) {
      return res.status(401).json({ error: 'unauthorized' });
    }

    const parsed = members.parseEnterpriseParam(req.params.enterpriseId);
    if (!parsed.ok) {
      return res.status(400).json({ error: 'invalid_enterprise_id' });
    }

    if (!(await canManageEnterpriseMembers(user, parsed.enterprisePk))) {
      return res.status(403).json({ error: 'forbidden' });
    }

    const targetUserId = Number(req.params.userId);
    const result = await members.patchMember(parsed.enterprisePk, targetUserId, req.body || {});
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error, details: result.details });
    }
    return res.status(result.status).json(result.member);
  } catch (err) {
    console.error('[enterprises/members PATCH]', err.message);
    return res.status(500).json({ error: 'internal_error' });
  }
});

router.delete('/:enterpriseId/members/:userId', async (req, res) => {
  try {
    const user = await resolveBearerUser(req);
    if (!user) {
      return res.status(401).json({ error: 'unauthorized' });
    }

    const parsed = members.parseEnterpriseParam(req.params.enterpriseId);
    if (!parsed.ok) {
      return res.status(400).json({ error: 'invalid_enterprise_id' });
    }

    if (!(await canManageEnterpriseMembers(user, parsed.enterprisePk))) {
      return res.status(403).json({ error: 'forbidden' });
    }

    const targetUserId = Number(req.params.userId);
    const result = await members.deleteMember(parsed.enterprisePk, targetUserId);
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.status(200).json(result.member);
  } catch (err) {
    console.error('[enterprises/members DELETE]', err.message);
    return res.status(500).json({ error: 'internal_error' });
  }
});

module.exports = { enterprisesRouter: router };