import ExcelJS from 'exceljs';
import { detectarFormato, parseExcel, parseExcelAsync } from '../../../../server/modules/acomodacoes/import/parse';

async function criarXlsxBuffer(rows: Record<string, unknown>[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Sheet1');
  if (rows.length > 0) {
    const keys = Object.keys(rows[0]);
    ws.columns = keys.map((k) => ({ header: k, key: k }));
    for (const r of rows) {
      ws.addRow(r);
    }
  }
  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}

describe('parse-estruturado', () => {
  it('detecta .xlsx e .csv por extensão', () => {
    expect(detectarFormato('inventario.xlsx')).toBe('xlsx');
    expect(detectarFormato('inventario.csv')).toBe('csv');
    expect(detectarFormato('doc.pdf')).toBe('pdf');
  });

  it('parseExcelAsync retorna linhas determinísticas do .xlsx via ExcelJS', async () => {
    const buffer = await criarXlsxBuffer([
      {
        codigo_externo: 'A1',
        empreendimento: 'hotel-demo-1',
        tipo: 'apto',
        titulo: 'Suite',
        quartos: 2,
        capacidade_max: 4,
        config_sala: 'nenhum',
        config_banheiro: 'so_wc_social',
        preco_diaria: 300,
      },
    ]);

    const rows = await parseExcelAsync(buffer, 'xlsx');
    expect(rows).toHaveLength(1);
    expect(rows[0].codigo_externo).toBe('A1');
    expect(rows[0].titulo).toBe('Suite');
    expect(Number(rows[0].capacidade_max)).toBe(4);
  });

  it('parseExcel lê .csv de forma resiliente', () => {
    const csv = [
      'codigo_externo,empreendimento,tipo,titulo,quartos,capacidade_max,config_sala,config_banheiro,preco_diaria',
      'B2,hotel-demo-2,casa,Casa 3Q,3,8,nenhum,so_suite,500',
    ].join('\n');
    const buffer = Buffer.from(csv, 'utf8');
    const rows = parseExcel(buffer, 'csv');
    expect(rows.length).toBeGreaterThanOrEqual(1);
    expect(rows[0].codigo_externo).toBe('B2');
    expect(rows[0].titulo).toBe('Casa 3Q');
  });
});
