/**
 * Hotel Engine Service — Onda 5
 * Unifica o catálogo hierárquico de hotéis (enterprises / empreendimentos)
 * com acomodações e associação de parceiros comerciais (PEA) com termos comerciais vigentes.
 */

import { and, asc, desc, eq, gte, ilike, inArray, lte, or, sql } from 'drizzle-orm';
import { db } from '../../../lib/db';
import { empreendimentos, type Empreendimento } from '../../../../backend/src/db/schema/empreendimentos';
import { acomodacoes } from '../../../../backend/src/db/schema/acomodacoes';
import {
  partners,
  partnerEmpreendimentoAssociations,
  partnerCommercialTerms,
  type PartnerCommercialTerm,
} from '../../../../backend/src/db/schema/partners';
import {
  computeEarningCents,
  isCommercialTermsEffectiveAt,
  isPeaEffectiveAt,
} from '../../partners/services/partner-commercial-terms.util';


/**
 * Haversine formula para calcular distancia em km entre dois pontos geograficos
 */
export function calculateHaversineDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

/** Interpreta datas de estadia YYYY-MM-DD em calendário UTC (sem drift de fuso). */
export function parseCalendarDateIso(iso: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!match) return new Date(iso);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return new Date(Date.UTC(year, month - 1, day));
}

/**
 * Calculador de multiplicador sazonal baseado em alta/baixa temporada de turismo
 */
export function getSeasonalMultiplier(checkInDate: Date): { multiplier: number; seasonName: string } {
  const month = checkInDate.getUTCMonth() + 1;
  if (month === 12 || month === 1 || month === 7) return { multiplier: 1.30, seasonName: 'alta_temporada' };
  if (month === 2 || month === 10) return { multiplier: 1.15, seasonName: 'media_temporada' };
  return { multiplier: 1.0, seasonName: 'baixa_temporada' };
}

export interface HotelCatalogQuery {
  cidade?: string;
  status?: string;
  search?: string;
  page?: number;
  limit?: number;
  latitude?: number;
  longitude?: number;
  radiusKm?: number;
}

export interface HotelPartnerSummary {
  partnerId: string;
  displayName: string;
  code: string;
  associationId: string;
  associationRole: string;
  associationStatus: string;
  commercialTerms?: {
    id: string;
    rateKind: string;
    rateBps: number;
    fixedAmountCents?: number | null;
    basis: string;
    status: string;
    version: number;
  } | null;
}

export interface HotelCatalogItem {
  id: number;
  slug: string;
  hotelId: string;
  nomeOficial: string;
  tipo: string;
  cidade: string;
  status: string;
  ativo: boolean;
  metadata: Record<string, unknown> | null;
  totalAcomodacoes: number;
  precoMinimoDiaria: number | null;
  precoMaximoDiaria: number | null;
  partnerSummary?: HotelPartnerSummary | null;
  distanceKm?: number | null;
}

export interface HotelBookingQuoteInput {
  hotelIdentifier: string; // id, hotelId ou slug
  acomodacaoId?: number;
  checkIn: string; // YYYY-MM-DD
  checkOut: string; // YYYY-MM-DD
  hospedes?: number;
  tPay?: string | Date;
}

export interface HotelBookingQuoteResult {
  hotel: {
    id: number;
    hotelId: string;
    nomeOficial: string;
    cidade: string;
  };
  acomodacao?: {
    id: number;
    titulo: string;
    precoDiaria: number;
    capacidadeMax: number;
  };
  stay: {
    checkIn: string;
    checkOut: string;
    nights: number;
    hospedes: number;
  };
  pricing: {
    pricePerNightCents: number;
    nights: number;
    grossTotalCents: number;
    currency: string;
    seasonalMultiplier?: number;
    seasonName?: string;
  };
  partnerSplit: {
    hasCommercialPartner: boolean;
    partnerId?: string;
    partnerName?: string;
    rateBps?: number;
    partnerShareCents: number;
    platformShareCents: number;
    termsBasis?: string;
    snapshotPolicy?: Record<string, unknown>;
  };
}

export class HotelEngineService {
  /**
   * Lista hotéis do catálogo enriquecidos com acomodações e parceiro comercial
   */
  async listHotelsCatalog(query: HotelCatalogQuery = {}): Promise<{
    items: HotelCatalogItem[];
    pagination: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };
  }> {
    const page = Math.max(1, query.page || 1);
    const limit = Math.max(1, Math.min(100, query.limit || 20));
    const offset = (page - 1) * limit;

    const conditions = [];

    if (query.status) {
      conditions.push(eq(empreendimentos.status, query.status));
    }
    if (query.cidade) {
      conditions.push(ilike(empreendimentos.cidade, `%${query.cidade}%`));
    }
    if (query.search) {
      const term = `%${query.search}%`;
      conditions.push(
        or(
          ilike(empreendimentos.nomeOficial, term),
          ilike(empreendimentos.slug, term),
          ilike(empreendimentos.hotelId, term),
        ),
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    // Busca registros de empreendimentos
    const [rows, countResult] = await Promise.all([
      db
        .select()
        .from(empreendimentos)
        .where(whereClause)
        .orderBy(asc(empreendimentos.nomeOficial))
        .limit(limit)
        .offset(offset),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(empreendimentos)
        .where(whereClause),
    ]);

    const total = countResult[0]?.count || 0;
    const totalPages = Math.ceil(total / limit);

    if (rows.length === 0) {
      return {
        items: [],
        pagination: { page, limit, total, totalPages },
      };
    }

    const empIds = rows.map((r) => r.id);
    const hotelIds = rows.map((r) => r.hotelId);

    // Busca agregados de acomodações para os hotéis
    const acomodacaoStats = await db
      .select({
        hotelId: acomodacoes.hotelId,
        count: sql<number>`count(*)::int`,
        minPreco: sql<number | null>`min(coalesce(${acomodacoes.precoDiaria}, 0))::numeric`,
        maxPreco: sql<number | null>`max(coalesce(${acomodacoes.precoDiaria}, 0))::numeric`,
      })
      .from(acomodacoes)
      .where(inArray(acomodacoes.hotelId, hotelIds))
      .groupBy(acomodacoes.hotelId);

    const statsMap = new Map<string, { count: number; min: number | null; max: number | null }>();
    for (const s of acomodacaoStats) {
      statsMap.set(s.hotelId, {
        count: Number(s.count) || 0,
        min: s.minPreco != null ? Number(s.minPreco) : null,
        max: s.maxPreco != null ? Number(s.maxPreco) : null,
      });
    }

    // Busca associações com parceiros (priorizando commercial_owner)
    const associations = await db
      .select({
        association: partnerEmpreendimentoAssociations,
        partner: partners,
      })
      .from(partnerEmpreendimentoAssociations)
      .innerJoin(partners, eq(partnerEmpreendimentoAssociations.partnerId, partners.id))
      .where(
        and(
          inArray(partnerEmpreendimentoAssociations.empreendimentoId, empIds),
          eq(partnerEmpreendimentoAssociations.status, 'active'),
        ),
      );

    const peaIds = associations.map((a) => a.association.id);

    // Busca termos comerciais ativos das associações encontradas
    const terms = peaIds.length > 0
      ? await db
          .select()
          .from(partnerCommercialTerms)
          .where(
            and(
              inArray(partnerCommercialTerms.peaId, peaIds),
              eq(partnerCommercialTerms.status, 'active'),
            ),
          )
      : [];

    const termsMap = new Map<string, PartnerCommercialTerm>();
    for (const t of terms) {
      termsMap.set(t.peaId, t);
    }

    const partnerMap = new Map<number, HotelPartnerSummary>();
    for (const a of associations) {
      const p = a.partner;
      const assoc = a.association;
      const t = termsMap.get(assoc.id);

      // Prioriza commercial_owner caso haja mais de um
      const existing = partnerMap.get(assoc.empreendimentoId);
      if (!existing || assoc.associationRole === 'commercial_owner') {
        partnerMap.set(assoc.empreendimentoId, {
          partnerId: p.id,
          displayName: p.displayName,
          code: p.code,
          associationId: assoc.id,
          associationRole: assoc.associationRole,
          associationStatus: assoc.status,
          commercialTerms: t
            ? {
                id: t.id,
                rateKind: t.rateKind,
                rateBps: t.rateBps,
                fixedAmountCents: t.fixedAmountCents != null ? Number(t.fixedAmountCents) : null,
                basis: t.basis,
                status: t.status,
                version: t.version,
              }
            : null,
        });
      }
    }

    const items: HotelCatalogItem[] = rows.map((r) => {
      const stats = statsMap.get(r.hotelId);
      return {
        id: r.id,
        slug: r.slug,
        hotelId: r.hotelId,
        nomeOficial: r.nomeOficial,
        tipo: r.tipo,
        cidade: r.cidade,
        status: r.status,
        ativo: r.ativo,
        metadata: (r.metadata as Record<string, unknown>) || null,
        totalAcomodacoes: stats?.count || 0,
        precoMinimoDiaria: stats?.min ?? null,
        precoMaximoDiaria: stats?.max ?? null,
        partnerSummary: partnerMap.get(r.id) || null,
        distanceKm: (query.latitude != null && query.longitude != null && r.metadata && (r.metadata as any).latitude != null && (r.metadata as any).longitude != null)
          ? calculateHaversineDistanceKm(query.latitude, query.longitude, Number((r.metadata as any).latitude), Number((r.metadata as any).longitude))
          : null,
      };
    });

    const filteredItems = (query.radiusKm != null && query.latitude != null && query.longitude != null)
      ? items.filter((it) => it.distanceKm != null && it.distanceKm <= (query.radiusKm as number))
      : items;
    return {
      items: filteredItems,
      pagination: {
        page,
        limit,
        total,
        totalPages,
      },
    };
  }

  /**
   * Busca um hotel específico por ID, hotelId ou slug, com suas acomodações e parceiro
   */
  async getHotelDetails(identifier: string | number, tPay: Date | string = new Date()): Promise<{
    hotel: Empreendimento;
    acomodacoes: Array<{
      id: number;
      titulo: string;
      precoDiaria: number | null;
      capacidadeMax: number;
      quartos: number;
    }>;
    partnerSummary: HotelPartnerSummary | null;
  } | null> {
    const isNum = typeof identifier === 'number' || /^\d+$/.test(String(identifier));
    const numId = isNum ? Number(identifier) : -1;
    const strId = String(identifier).trim();

    const [hotel] = await db
      .select()
      .from(empreendimentos)
      .where(
        or(
          isNum ? eq(empreendimentos.id, numId) : undefined,
          eq(empreendimentos.hotelId, strId),
          eq(empreendimentos.slug, strId),
        ),
      )
      .limit(1);

    if (!hotel) return null;

    const [hotelAcomodacoes, associations] = await Promise.all([
      db
        .select({
          id: acomodacoes.id,
          titulo: acomodacoes.titulo,
          precoDiaria: sql<number | null>`${acomodacoes.precoDiaria}::numeric`,
          capacidadeMax: acomodacoes.capacidadeMax,
          quartos: acomodacoes.quartos,
        })
        .from(acomodacoes)
        .where(eq(acomodacoes.hotelId, hotel.hotelId))
        .orderBy(asc(acomodacoes.titulo)),
      db
        .select({
          association: partnerEmpreendimentoAssociations,
          partner: partners,
        })
        .from(partnerEmpreendimentoAssociations)
        .innerJoin(partners, eq(partnerEmpreendimentoAssociations.partnerId, partners.id))
        .where(
          and(
            eq(partnerEmpreendimentoAssociations.empreendimentoId, hotel.id),
            eq(partnerEmpreendimentoAssociations.status, 'active'),
          ),
        ),
    ]);

    let partnerSummary: HotelPartnerSummary | null = null;
    const effectiveAssociation = associations.find((a) =>
      isPeaEffectiveAt(a.association, tPay) && a.association.associationRole === 'commercial_owner',
    ) || associations[0];

    if (effectiveAssociation) {
      const [terms] = await db
        .select()
        .from(partnerCommercialTerms)
        .where(
          and(
            eq(partnerCommercialTerms.peaId, effectiveAssociation.association.id),
            eq(partnerCommercialTerms.status, 'active'),
          ),
        )
        .orderBy(desc(partnerCommercialTerms.version))
        .limit(1);

      const isEffectiveTerms = terms ? isCommercialTermsEffectiveAt(terms, tPay) : false;

      partnerSummary = {
        partnerId: effectiveAssociation.partner.id,
        displayName: effectiveAssociation.partner.displayName,
        code: effectiveAssociation.partner.code,
        associationId: effectiveAssociation.association.id,
        associationRole: effectiveAssociation.association.associationRole,
        associationStatus: effectiveAssociation.association.status,
        commercialTerms: isEffectiveTerms && terms
          ? {
              id: terms.id,
              rateKind: terms.rateKind,
              rateBps: terms.rateBps,
              fixedAmountCents: terms.fixedAmountCents != null ? Number(terms.fixedAmountCents) : null,
              basis: terms.basis,
              status: terms.status,
              version: terms.version,
            }
          : null,
      };
    }

    return {
      hotel,
      acomodacoes: hotelAcomodacoes.map((a) => ({
        id: a.id,
        titulo: a.titulo,
        precoDiaria: a.precoDiaria != null ? Number(a.precoDiaria) : null,
        capacidadeMax: a.capacidadeMax,
        quartos: a.quartos,
      })),
      partnerSummary,
    };
  }

  /**
   * Calcula cotação de diárias de hotel com projeção da repartição comercial do parceiro
   */
  async calculateBookingQuote(input: HotelBookingQuoteInput): Promise<HotelBookingQuoteResult> {
    const tPay = input.tPay || new Date();
    const details = await this.getHotelDetails(input.hotelIdentifier, tPay);
    if (!details) {
      throw new Error(`Hotel não encontrado: ${input.hotelIdentifier}`);
    }

    const { hotel, acomodacoes: acs, partnerSummary } = details;

    const selectedAcomodacao = input.acomodacaoId
      ? acs.find((a) => a.id === input.acomodacaoId)
      : acs[0];

    const dailyRate = selectedAcomodacao?.precoDiaria ?? 250;
    const dailyRateCents = Math.round(dailyRate * 100);

    const dIn = parseCalendarDateIso(input.checkIn);
    const dOut = parseCalendarDateIso(input.checkOut);
    const diffMs = dOut.getTime() - dIn.getTime();
    const nights = Math.max(1, Math.round(diffMs / (1000 * 60 * 60 * 24)));

    const seasonal = getSeasonalMultiplier(dIn);
    const grossTotalCents = Math.round(dailyRateCents * nights * seasonal.multiplier);

    let partnerShareCents = 0;
    let rateBps = 0;
    let termsBasis: string | undefined;
    let snapshotPolicy: Record<string, unknown> | undefined;

    if (partnerSummary?.commercialTerms && partnerSummary.commercialTerms.status === 'active') {
      const terms = partnerSummary.commercialTerms;
      rateBps = terms.rateBps;
      termsBasis = terms.basis;

      if (terms.rateKind === 'percent_bps') {
        partnerShareCents = computeEarningCents(grossTotalCents, rateBps);
      } else if (terms.fixedAmountCents != null) {
        partnerShareCents = Number(terms.fixedAmountCents);
      }

      snapshotPolicy = {
        peaId: partnerSummary.associationId,
        termsId: terms.id,
        rateKind: terms.rateKind,
        rateBps,
        basis: termsBasis,
        tPay: typeof tPay === 'string' ? tPay : tPay.toISOString(),
      };
    }

    const platformShareCents = Math.max(0, grossTotalCents - partnerShareCents);

    return {
      hotel: {
        id: hotel.id,
        hotelId: hotel.hotelId,
        nomeOficial: hotel.nomeOficial,
        cidade: hotel.cidade,
      },
      acomodacao: selectedAcomodacao
        ? {
            id: selectedAcomodacao.id,
            titulo: selectedAcomodacao.titulo,
            precoDiaria: dailyRate,
            capacidadeMax: selectedAcomodacao.capacidadeMax,
          }
        : undefined,
      stay: {
        checkIn: input.checkIn,
        checkOut: input.checkOut,
        nights,
        hospedes: input.hospedes || 2,
      },
      pricing: {
        pricePerNightCents: dailyRateCents,
        nights,
        grossTotalCents,
        seasonalMultiplier: seasonal.multiplier,
        seasonName: seasonal.seasonName,
        currency: 'BRL',
      },
      partnerSplit: {
        hasCommercialPartner: Boolean(partnerSummary?.partnerId),
        partnerId: partnerSummary?.partnerId,
        partnerName: partnerSummary?.displayName,
        rateBps: rateBps > 0 ? rateBps : undefined,
        partnerShareCents,
        platformShareCents,
        termsBasis,
        snapshotPolicy,
      },
    };
  }
}

export const hotelEngineService = new HotelEngineService();
