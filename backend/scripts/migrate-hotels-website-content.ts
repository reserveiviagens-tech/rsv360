#!/usr/bin/env node
/**
 * Script CLI: Migração de Hotéis website_content → empreendimentos (Fase 3)
 * Uso:
 *   npx tsx scripts/migrate-hotels-website-content.ts [--dry-run] [--limit=N]
 */

import 'dotenv/config';
import { migrateWebsiteContentHotels } from '../../server/modules/acomodacoes/sync/migrate-website-content-hotels';

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const limitArg = args.find((a) => a.startsWith('--limit='));
const limit = limitArg ? parseInt(limitArg.split('=')[1], 10) : undefined;

async function run() {
  console.log('🚀 [MIGRAÇÃO HOTEIS] Iniciando sincronização website_content → empreendimentos...');
  if (dryRun) console.log('⚠️ [DRY-RUN] Nenhuma alteração será gravada.');
  if (limit) console.log(`📊 [LIMITE] Apenas os primeiros ${limit} registros.`);

  const report = await migrateWebsiteContentHotels({ dryRun, limit });

  console.log('\n==================================================');
  console.log('📊 RELATÓRIO FINAL DA MIGRAÇÃO (FASE 3)');
  console.log('==================================================');
  console.log(`Hotéis encontrados:         ${report.totalEncontrados}`);
  console.log(`Empreendimentos inseridos:  ${report.empreendimentosInseridos}`);
  console.log(`Empreendimentos atualizados:${report.empreendimentosAtualizados}`);
  console.log(`Acomodações criadas:        ${report.acomodacoesCriadas}`);
  console.log(`Total de falhas:            ${report.erros.length}`);

  if (report.erros.length > 0) {
    console.error('\n❌ Erros registrados:');
    report.erros.forEach((e) => console.error(` - [${e.hotel}]: ${e.error}`));
    process.exit(1);
  }

  console.log('\n✅ Migração de hotéis concluída com sucesso!\n');
  process.exit(0);
}

run().catch((err) => {
  console.error('❌ Falha fatal na migração:', err);
  process.exit(1);
});
