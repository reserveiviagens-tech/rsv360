import ExcelJS from 'exceljs';

export const COLUNAS_MODELO = [
  'codigo_externo',
  'empreendimento',
  'tipo',
  'titulo',
  'quartos',
  'capacidade_max',
  'config_sala',
  'config_banheiro',
  'preco_diaria',
  'utensilios',
  'eletrodomesticos',
  'amenidades',
] as const;

const LINHA_EXEMPLO: Record<string, string | number> = {
  codigo_externo: 'APT-101',
  empreendimento: 'hotel-demo-1',
  tipo: 'apto',
  titulo: 'Apartamento Família 2Q',
  quartos: 2,
  capacidade_max: 6,
  config_sala: 'nenhum',
  config_banheiro: 'so_wc_social',
  preco_diaria: 350,
  utensilios: 'panela;frigideira;copos',
  eletrodomesticos: 'geladeira;micro-ondas',
  amenidades: 'ar_condicionado;wifi',
};

export async function gerarModeloXlsxAsyncBuffer(): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('acomodacoes');
  worksheet.columns = COLUNAS_MODELO.map((col) => ({ header: col, key: col }));
  worksheet.addRow({ ...LINHA_EXEMPLO });
  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export function gerarModeloXlsxBuffer(): Promise<Buffer> | Buffer {
  return gerarModeloXlsxAsyncBuffer();
}

module.exports = { COLUNAS_MODELO, gerarModeloXlsxBuffer, gerarModeloXlsxAsyncBuffer };
