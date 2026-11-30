/**
 * Testes Unitários: Migração de Hotéis website_content → empreendimentos (Fase 3)
 */

import { describe, it, expect, beforeEach, jest } from '@jest/globals';

const mockDbSelect = jest.fn<any>();
const mockDbInsert = jest.fn<any>();
const mockDbUpdate = jest.fn<any>();

jest.mock('../../../../server/lib/db', () => ({
  db: {
    select: () => mockDbSelect(),
    insert: (...args: any[]) => mockDbInsert(...args),
    update: (...args: any[]) => mockDbUpdate(...args),
  },
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { migrateWebsiteContentHotels } = require('../../../../server/modules/acomodacoes/sync/migrate-website-content-hotels');

describe('Migrate Website Content Hotels (Fase 3)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('deve simular migração em modo dry-run sem chamar insert no banco', async () => {
    const report = await migrateWebsiteContentHotels({ dryRun: true, limit: 5 });

    expect(report.isDryRun).toBe(true);
    expect(report.totalEncontrados).toBe(5);
    expect(report.empreendimentosInseridos).toBe(5);
    expect(report.acomodacoesCriadas).toBe(5);
    expect(report.erros).toHaveLength(0);
    expect(mockDbInsert).not.toHaveBeenCalled();
  });

  it('deve utilizar os hotéis catalogados com fallback seguro quando website_content estiver vazio', async () => {
    // Simula website_content retornando vazio
    const queryMock = {
      from: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      limit: jest.fn<any>().mockResolvedValue([]),
    };
    mockDbSelect.mockReturnValue(queryMock);

    const valuesMock = {
      values: jest.fn<any>().mockResolvedValue({ rowCount: 1 }),
    };
    mockDbInsert.mockReturnValue(valuesMock);

    const report = await migrateWebsiteContentHotels({ limit: 3 });

    expect(report.totalEncontrados).toBe(3);
    expect(report.erros).toHaveLength(0);
    expect(report.empreendimentosInseridos).toBe(3);
    expect(report.acomodacoesCriadas).toBe(3);
  });

  it('deve atualizar empreendimento caso já exista no banco (idempotência)', async () => {
    // Simula que o hotel já existe no banco
    const selectQueryMock = {
      from: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      limit: jest.fn<any>().mockResolvedValue([
        {
          id: 10,
          slug: 'aguas-da-fonte',
          hotelId: 'aguas-da-fonte',
          nomeOficial: 'Águas da Fonte',
          nomeNormalizado: 'aguas da fonte',
          cidade: 'Caldas Novas',
          metadata: {},
        },
      ]),
    };
    mockDbSelect.mockReturnValue(selectQueryMock);

    const updateSetMock = {
      set: jest.fn().mockReturnThis(),
      where: jest.fn<any>().mockResolvedValue({ rowCount: 1 }),
    };
    mockDbUpdate.mockReturnValue(updateSetMock);

    const report = await migrateWebsiteContentHotels({ limit: 1 });

    expect(report.totalEncontrados).toBe(1);
    expect(report.empreendimentosAtualizados).toBe(1);
    expect(report.empreendimentosInseridos).toBe(0);
    expect(report.erros).toHaveLength(0);
  });
});
