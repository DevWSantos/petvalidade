export interface ParsedProductRow {
  barcode: string;
  name: string;
  category: string;
  brand: string;
  unit: string;
  alert_days_before: number;
}

export interface CsvParseSummary {
  delimiter: string;
  totalDataRows: number;
  items: ParsedProductRow[];
  duplicateBarcodesInFile: number;
  ignoredRows: number;
  ignoredSamples: string[];
  error?: string;
}

function normalizeHeader(h: string): string {
  return h
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

// Parser RFC-4180 completo (suporta quebras de linha dentro de aspas)
function parseCsvRows(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        row.push(field.trim());
        field = '';
      } else if (ch === '\r') {
        if (text[i + 1] === '\n') i++;
        row.push(field.trim());
        if (row.some((c) => c.length > 0)) rows.push(row);
        row = [];
        field = '';
      } else if (ch === '\n') {
        row.push(field.trim());
        if (row.some((c) => c.length > 0)) rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((c) => c.length > 0)) rows.push(row);
  }

  return rows;
}

export async function parseProductsCsvFile(file: File): Promise<CsvParseSummary> {
  const buffer = await file.arrayBuffer();
  let text = '';
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    text = new TextDecoder('windows-1252').decode(buffer);
  }

  text = text.replace(/^\uFEFF/, '');
  const firstBreak = text.search(/\r?\n/);
  const firstLine = firstBreak === -1 ? text : text.slice(0, firstBreak);

  const semicolonCount = (firstLine.match(/;/g) || []).length;
  const commaCount = (firstLine.match(/,/g) || []).length;
  const delimiter = semicolonCount >= commaCount ? ';' : ',';

  const rows = parseCsvRows(text, delimiter);
  if (rows.length < 2) {
    return {
      delimiter,
      totalDataRows: 0,
      items: [],
      duplicateBarcodesInFile: 0,
      ignoredRows: 0,
      ignoredSamples: [],
      error: 'O arquivo CSV precisa ter cabeçalho e ao menos 1 linha de produto.'
    };
  }

  const headers = rows[0].map(normalizeHeader);
  const findCol = (aliases: string[]) => headers.findIndex((h) => aliases.includes(h));

  const barcodeIdx = findCol(['barcode', 'codigo_barras', 'codigo_de_barras', 'ean', 'ean13', 'gtin', 'codigo', 'sku', 'cod']);
  const nameIdx = findCol(['name', 'nome', 'produto', 'descricao', 'descricao_produto', 'item']);
  const categoryIdx = findCol(['category', 'categoria', 'grupo', 'departamento', 'secao']);
  const brandIdx = findCol(['brand', 'marca', 'fabricante', 'fornecedor']);
  const unitIdx = findCol(['unit', 'unidade', 'un', 'medida']);
  const alertIdx = findCol(['alert_days_before', 'dias_alerta', 'alerta', 'dias']);

  if (barcodeIdx === -1 || nameIdx === -1) {
    return {
      delimiter,
      totalDataRows: rows.length - 1,
      items: [],
      duplicateBarcodesInFile: 0,
      ignoredRows: 0,
      ignoredSamples: [],
      error: 'Colunas obrigatórias não encontradas. O CSV precisa ter colunas de Código/EAN e Nome/Descrição.'
    };
  }

  const items: ParsedProductRow[] = [];
  const seenBarcodes = new Set<string>();
  let duplicateBarcodesInFile = 0;
  let ignoredRows = 0;
  const ignoredSamples: string[] = [];

  for (let i = 1; i < rows.length; i++) {
    const cols = rows[i];
    const barcode = (cols[barcodeIdx] || '').trim().slice(0, 50);
    const name = (cols[nameIdx] || '').replace(/\s+/g, ' ').trim().slice(0, 180);

    if (!barcode || !name) {
      ignoredRows++;
      if (ignoredSamples.length < 5) {
        ignoredSamples.push(`Linha ${i + 1}: ${!barcode ? 'sem código/EAN' : 'sem nome'}`);
      }
      continue;
    }

    if (seenBarcodes.has(barcode)) {
      duplicateBarcodesInFile++;
    } else {
      seenBarcodes.add(barcode);
    }

    const category = ((categoryIdx !== -1 ? cols[categoryIdx] : '') || 'Geral').trim().slice(0, 80) || 'Geral';
    const brand = ((brandIdx !== -1 ? cols[brandIdx] : '') || 'Sem Marca').trim().slice(0, 80) || 'Sem Marca';
    const unit = ((unitIdx !== -1 ? cols[unitIdx] : '') || 'UN').trim().toUpperCase().slice(0, 20) || 'UN';
    const rawAlert = alertIdx !== -1 ? Number(cols[alertIdx]) : 120;
    const alert_days_before = Number.isFinite(rawAlert) && rawAlert >= 1 && rawAlert <= 365 ? Math.round(rawAlert) : 120;

    items.push({ barcode, name, category, brand, unit, alert_days_before });
  }

  return {
    delimiter,
    totalDataRows: rows.length - 1,
    items,
    duplicateBarcodesInFile,
    ignoredRows,
    ignoredSamples
  };
}

export function downloadProductCsvTemplate() {
  const content =
    '\uFEFF' +
    [
      'codigo_barras;nome;categoria;marca;unidade;dias_alerta',
      '7891000100101;Racao Premier Formula Caes Adultos 15kg;Racao Seca;Premier Pet;PCT;120',
      '7891000200202;Petisco Bifinho Carne para Caes 60g;Petiscos;Kelco;UN;120'
    ].join('\n');

  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'modelo-importacao-produtos.csv';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
