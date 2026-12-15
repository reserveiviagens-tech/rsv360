/**
 * Serviço de Migração: website_content → empreendimentos & acomodacoes (Fase 3)
 * Migração hierárquica e idempotente dos 41 hotéis legados.
 */

import { eq, or, sql } from 'drizzle-orm';
import { db } from '../../../lib/db';
import { empreendimentos } from '../../../../backend/src/db/schema/empreendimentos';
import { acomodacoes } from '../../../../backend/src/db/schema/acomodacoes';
import { websiteContent } from '../../../../backend/src/db/schema/website-content';
import { slugify } from '../import/normalizar';
import {
  CALDAS_EMPREENDIMENTOS_CATALOGO,
  type EmpreendimentoCatalogoItem,
} from './caldas-empreendimentos-catalog';

export interface MigrationOptions {
  limit?: number;
  dryRun?: boolean;
}

export interface MigrationReport {
  totalEncontrados: number;
  empreendimentosInseridos: number;
  empreendimentosAtualizados: number;
  acomodacoesCriadas: number;
  erros: Array<{ hotel: string; error: string }>;
  isDryRun: boolean;
}

function normalizarNome(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim();
}

function extractCityState(location?: string | null): { city: string; state: string } {
  if (!location) return { city: 'Caldas Novas', state: 'GO' };

  if (location.includes(',')) {
    const parts = location.split(',').map((p) => p.trim());
    return {
      city: parts[0] || 'Caldas Novas',
      state: parts[1]?.toUpperCase() || 'GO',
    };
  }

  return { city: location.trim(), state: 'GO' };
}

export async function migrateWebsiteContentHotels(
  options: MigrationOptions = {},
): Promise<MigrationReport> {
  const { limit, dryRun = false } = options;
  const report: MigrationReport = {
    totalEncontrados: 0,
    empreendimentosInseridos: 0,
    empreendimentosAtualizados: 0,
    acomodacoesCriadas: 0,
    erros: [],
    isDryRun: dryRun,
  };

  try {
    // 1. Tentar ler da tabela website_content
    let rawHotels: Array<{
      id: number;
      contentId?: string | null;
      title: string;
      description?: string | null;
      images?: unknown;
      metadata?: any;
      status?: string | null;
    }> = [];

    try {
      rawHotels = await db
        .select()
        .from(websiteContent)
        .where(eq(websiteContent.pageType, 'hotels'));
    } catch {
      // Tabela website_content vazia ou em mock
      rawHotels = [];
    }

    // 2. Se website_content estiver vazio, usar o catálogo canônico como fallback
    let sourceHotels: Array<{
      id?: number;
      title: string;
      slug: string;
      hotelId: string;
      description?: string;
      images?: string[];
      metadata?: Record<string, unknown>;
      city: string;
      price?: number;
      maxGuests?: number;
    }> = [];

    if (rawHotels.length > 0) {
      sourceHotels = rawHotels.map((h) => {
        const meta = (h.metadata as Record<string, unknown>) || {};
        const locationStr = typeof meta.location === 'string' ? meta.location : null;
        const { city } = extractCityState(locationStr);
        const slug = slugify(h.title);

        return {
          id: h.id,
          title: h.title,
          slug,
          hotelId: slug,
          description: h.description || undefined,
          images: Array.isArray(h.images) ? (h.images as string[]) : [],
          metadata: meta,
          city,
          price: Number(meta.price || meta.originalPrice || 250),
          maxGuests: Number(meta.maxGuests || 4),
        };
      });
    } else {
      // Fallback para os 41 hotéis catalogados
      const catalog = CALDAS_EMPREENDIMENTOS_CATALOGO.slice(0, 41);
      sourceHotels = catalog.map((c, index) => ({
        id: index + 1,
        title: c.nomeOficial,
        slug: c.slug,
        hotelId: c.hotelId,
        city: 'Caldas Novas',
        price: 250,
        maxGuests: 4,
        metadata: {
          migrated_from: 'catalog_fallback',
          original_id: index + 1,
        },
      }));
    }

    if (limit && limit > 0) {
      sourceHotels = sourceHotels.slice(0, limit);
    }

    report.totalEncontrados = sourceHotels.length;

    // 3. Executar upsert para cada hotel
    for (const h of sourceHotels) {
      try {
        const nomeNormalizado = normalizarNome(h.title);

        if (dryRun) {
          report.empreendimentosInseridos += 1;
          report.acomodacoesCriadas += 1;
          continue;
        }

        // Verifica existência prévia
        const [existente] = await db
          .select()
          .from(empreendimentos)
          .where(
            or(
              eq(empreendimentos.slug, h.slug),
              eq(empreendimentos.hotelId, h.hotelId),
              sql`lower(${empreendimentos.nomeNormalizado}) = ${nomeNormalizado}`,
            ),
          )
          .limit(1);

        const metadataPayload = {
          ...(existente?.metadata as Record<string, unknown> || {}),
          ...(h.metadata || {}),
          migrated_from: 'website_content',
          migrated_at: new Date().toISOString(),
          original_id: h.id,
        };

        let targetHotelId = h.hotelId;

        if (existente) {
          targetHotelId = existente.hotelId;
          await db
            .update(empreendimentos)
            .set({
              nomeOficial: h.title,
              nomeNormalizado,
              cidade: h.city || existente.cidade || 'Caldas Novas',
              websiteContentId: h.id ? String(h.id) : existente.websiteContentId,
              metadata: metadataPayload,
              atualizadoEm: new Date(),
            })
            .where(eq(empreendimentos.id, existente.id));

          report.empreendimentosAtualizados += 1;
        } else {
          await db.insert(empreendimentos).values({
            slug: h.slug,
            hotelId: h.hotelId,
            nomeOficial: h.title,
            nomeNormalizado,
            tipo: 'condominio',
            cidade: h.city || 'Caldas Novas',
            status: 'aprovado',
            ativo: true,
            websiteContentId: h.id ? String(h.id) : null,
            metadata: metadataPayload,
          });

          report.empreendimentosInseridos += 1;
        }

        // Verifica ou cria acomodação padrão vinculada
        const [acomodacaoExistente] = await db
          .select()
          .from(acomodacoes)
          .where(eq(acomodacoes.hotelId, targetHotelId))
          .limit(1);

        if (!acomodacaoExistente) {
          await db.insert(acomodacoes).values({
            hotelId: targetHotelId,
            titulo: `${h.title} - Suíte Padrão`,
            quartos: 1,
            capacidadeMax: h.maxGuests || 4,
            capacidadeBase: 2,
            precoDiaria: String(h.price || 250),
            precoFimSemana: String((h.price || 250) * 1.2),
            minNoites: 1,
            maxNoites: 30,
            politicaCancelamentoCurta: 'limitada',
            politicaCancelamentoLonga: 'restrita_longa',
          });
          report.acomodacoesCriadas += 1;
        }
      } catch (itemError: any) {
        report.erros.push({
          hotel: h.title,
          error: itemError?.message || String(itemError),
        });
      }
    }
  } catch (error: any) {
    report.erros.push({
      hotel: 'SYSTEM',
      error: error?.message || String(error),
    });
  }

  return report;
}
