/**
 * Affiliates Service (Issue #34)
 * Módulo de afiliados, indicações (referrals), comissões e payouts
 */

import { asc, desc, eq } from 'drizzle-orm';
import { db } from '../../../lib/db';
import {
  affiliates,
  affiliateReferrals,
  affiliatePayouts,
  affiliateCommissions,
  type Affiliate,
  type AffiliateReferral,
  type AffiliatePayout,
  type AffiliateCommission,
} from '../../../../backend/src/db/schema/affiliates';
import { empreendimentos } from '../../../../backend/src/db/schema/empreendimentos';

export class AffiliatesService {
  async getAffiliateById(id: number): Promise<Affiliate | null> {
    const [row] = await db
      .select()
      .from(affiliates)
      .where(eq(affiliates.id, id))
      .limit(1);
    return row || null;
  }

  async getAffiliateByUserId(userId: number): Promise<Affiliate | null> {
    const [row] = await db
      .select()
      .from(affiliates)
      .where(eq(affiliates.userId, userId))
      .limit(1);
    return row || null;
  }

  async getDefaultAffiliate(): Promise<Affiliate | null> {
    const [row] = await db
      .select()
      .from(affiliates)
      .where(eq(affiliates.status, 'active'))
      .orderBy(asc(affiliates.id))
      .limit(1);
    if (row) return row;

    const [anyRow] = await db
      .select()
      .from(affiliates)
      .orderBy(asc(affiliates.id))
      .limit(1);
    return anyRow || null;
  }

  async listReferrals(affiliateId: number): Promise<Array<AffiliateReferral & { enterpriseName?: string }>> {
    const rows = await db
      .select({
        referral: affiliateReferrals,
        enterpriseName: empreendimentos.nomeOficial,
      })
      .from(affiliateReferrals)
      .leftJoin(empreendimentos, eq(affiliateReferrals.enterpriseId, empreendimentos.id))
      .where(eq(affiliateReferrals.affiliateId, affiliateId))
      .orderBy(desc(affiliateReferrals.startedAt));

    return rows.map((r) => ({
      ...r.referral,
      enterpriseName: r.enterpriseName ?? undefined,
    }));
  }

  async listPayouts(affiliateId: number): Promise<AffiliatePayout[]> {
    return db
      .select()
      .from(affiliatePayouts)
      .where(eq(affiliatePayouts.affiliateId, affiliateId))
      .orderBy(desc(affiliatePayouts.createdAt));
  }

  async listCommissions(affiliateId: number): Promise<Array<AffiliateCommission & { enterpriseName?: string }>> {
    const rows = await db
      .select({
        commission: affiliateCommissions,
        enterpriseName: empreendimentos.nomeOficial,
      })
      .from(affiliateCommissions)
      .leftJoin(empreendimentos, eq(affiliateCommissions.enterpriseId, empreendimentos.id))
      .where(eq(affiliateCommissions.affiliateId, affiliateId))
      .orderBy(desc(affiliateCommissions.createdAt));

    return rows.map((r) => ({
      ...r.commission,
      enterpriseName: r.enterpriseName ?? undefined,
    }));
  }
}

export function formatAffiliate(a: Affiliate) {
  return {
    ...a,
    company_name: a.companyName ?? undefined,
    referral_code: a.referralCode,
    total_referrals: a.totalReferrals ?? 0,
    total_commission: Number(a.totalCommission ?? 0),
    total_paid: Number(a.totalPaid ?? 0),
    created_at: a.createdAt ? a.createdAt.toISOString() : undefined,
  };
}

export function formatReferral(r: AffiliateReferral & { enterpriseName?: string }) {
  return {
    ...r,
    affiliate_id: r.affiliateId,
    enterprise_id: r.enterpriseId,
    referral_code: r.referralCode,
    enterprise_name: r.enterpriseName,
    started_at: r.startedAt ? r.startedAt.toISOString() : undefined,
  };
}

export function formatPayout(p: AffiliatePayout) {
  return {
    ...p,
    affiliate_id: p.affiliateId,
    total_amount: Number(p.totalAmount ?? 0),
    commission_ids: (p.commissionIds as number[]) ?? [],
    payment_method: p.paymentMethod,
    created_at: p.createdAt ? p.createdAt.toISOString() : undefined,
    paid_at: p.paidAt ? p.paidAt.toISOString() : undefined,
  };
}

export function formatCommission(c: AffiliateCommission & { enterpriseName?: string }) {
  return {
    ...c,
    affiliate_id: c.affiliateId,
    enterprise_id: c.enterpriseId,
    base_amount: Number(c.baseAmount ?? 0),
    commission_amount: Number(c.commissionAmount ?? 0),
    commission_rate: Number(c.commissionRate ?? 0),
    period_start: c.periodStart,
    period_end: c.periodEnd,
    enterprise_name: c.enterpriseName,
    created_at: c.createdAt ? c.createdAt.toISOString() : undefined,
  };
}

export const affiliatesService = new AffiliatesService();
