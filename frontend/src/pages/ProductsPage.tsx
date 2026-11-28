import React, { useEffect, useState } from 'react';
import { Camera, ChevronLeft, ChevronRight, Download, FileSpreadsheet, Plus, Search, Upload, X } from 'lucide-react';
import { BarcodeScannerModal } from '../components/BarcodeScannerModal';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../services/api';
import { Product } from '../types';
import {
  CsvParseSummary,
  downloadProductCsvTemplate,
  ParsedProductRow,
  parseProductsCsvFile
} from '../utils/csvParser';

interface PaginatedProductsResponse {
  items: Product[];
  total: number;
  page: number;
  totalPages: number;
}

export function ProductsPage() {
  const { user } = useAuth();
  const canImport = user?.role === 'ADMIN' || user?.role === 'LEADER';

  const [products, setProducts] = useState<Product[]>([]);
  const [totalProducts, setTotalProducts] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [form, setForm] = useState({ barcode: '', name: '', category: 'Ração Seca', brand: '', unit: 'UN', alert_days_before: 120 });
  const [error, setError] = useState('');

  const [showImport, setShowImport] = useState(false);
  const [parsedItems, setParsedItems] = useState<ParsedProductRow[]>([]);
  const [parseInfo, setParseInfo] = useState<CsvParseSummary | null>(null);
  const [importMode, setImportMode] = useState<'update' | 'skip'>('update');
  const [importError, setImportError] = useState('');
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [importSummary, setImportSummary] = useState<{
    received: number;
    inserted: number;
    updated: number;
    skipped: number;
  } | null>(null);

  const load = async (targetPage = page) => {
    const res = await api.get<PaginatedProductsResponse>('/products', {
      params: { search: search || undefined, page: targetPage, limit: 50 }
    });
    setProducts(res.data.items);
    setTotalProducts(res.data.total);
    setPage(res.data.page);
    setTotalPages(res.data.totalPages);
  };

  useEffect(() => {
    load(page);
  }, [search, page]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/products', form);
      setShowForm(false);
      setForm({ barcode: '', name: '', category: 'Ração Seca', brand: '', unit: 'UN', alert_days_before: 120 });
      await load(1);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
      setError(msg || 'Erro ao cadastrar produto.');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setImportError('');
    setImportSummary(null);
    setParsedItems([]);
    setParseInfo(null);
    if (!file) return;

    const parsed = await parseProductsCsvFile(file);
    setParseInfo(parsed);
    if (parsed.error) {
      setImportError(parsed.error);
      return;
    }
    setParsedItems(parsed.items);
  };

  const handleRunImport = async () => {
    if (parsedItems.length === 0) return;
    setImporting(true);
    setImportError('');
    setImportSummary(null);

    const BATCH_SIZE = 2000;
    const totals = { received: 0, inserted: 0, updated: 0, skipped: 0 };

    try {
      for (let i = 0; i < parsedItems.length; i += BATCH_SIZE) {
        const chunk = parsedItems.slice(i, i + BATCH_SIZE);
        setProgress({ current: Math.min(i + chunk.length, parsedItems.length), total: parsedItems.length });
        const res = await api.post<{ received: number; inserted: number; updated: number; skipped: number }>(
          '/products/import',
          { mode: importMode, items: chunk }
        );
        totals.received += res.data.received;
        totals.inserted += res.data.inserted;
        totals.updated += res.data.updated;
        totals.skipped += res.data.skipped;
      }

      setImportSummary(totals);
      setParsedItems([]);
      await load(1);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
      setImportError(msg || 'Falha durante a importação em lote.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Catálogo de Produtos</h2>
          <p className="text-sm text-slate-500">
            Total no sistema: <strong className="text-slate-800">{totalProducts.toLocaleString('pt-BR')}</strong>{' '}
            {search ? 'itens encontrados para a busca' : 'itens cadastrados'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canImport && (
            <button
              onClick={() => {
                setShowImport(true);
                setImportSummary(null);
                setImportError('');
              }}
              className="inline-flex items-center gap-2 bg-slate-800 hover:bg-slate-700 text-white px-4 py-2 rounded-xl text-sm font-semibold"
            >
              <Upload className="w-4 h-4" /> Importar CSV (Excel)
            </button>
          )}
          <button
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-sm font-semibold"
          >
            <Plus className="w-4 h-4" /> Cadastrar Produto
          </button>
        </div>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white p-5 rounded-2xl border border-slate-200 space-y-4">
          {error && <div className="p-3 bg-red-50 text-red-700 text-sm rounded-lg">{error}</div>}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="flex gap-2">
              <input required placeholder="Código de Barras / EAN *" value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value })} className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <button type="button" onClick={() => setScannerOpen(true)} title="Ler código pela câmera" className="inline-flex items-center gap-1 px-3 py-2 bg-emerald-600 text-white text-sm font-semibold rounded-lg hover:bg-emerald-700">
                <Camera className="w-4 h-4" />
              </button>
            </div>
            <input required placeholder="Nome do Produto *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm md:col-span-2" />
            <input required placeholder="Marca *" value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
              <option>Ração Seca</option>
              <option>Ração Úmida</option>
              <option>Petiscos</option>
              <option>Medicamentos</option>
              <option>Higiene</option>
            </select>
            <div className="flex gap-2">
              <select value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm w-24">
                <option>UN</option><option>PCT</option><option>CX</option><option>KG</option>
              </select>
              <input type="number" min={1} value={form.alert_days_before} onChange={(e) => setForm({ ...form, alert_days_before: Number(e.target.value) })} title="Dias de antecedência para alerta" className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 text-sm text-slate-600">Cancelar</button>
            <button type="submit" className="px-5 py-2 bg-emerald-600 text-white text-sm font-semibold rounded-lg">Salvar Produto</button>
          </div>
        </form>
      )}

      {showImport && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2 font-bold text-lg text-slate-900">
                <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
                Importação em Massa de Produtos (CSV / Excel)
              </div>
              <button onClick={() => !importing && setShowImport(false)} className="p-1 rounded-lg hover:bg-slate-100">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600">
              <div>
                No Excel, salve a planilha como <strong>CSV (separado por vírgula ou ponto e vírgula)</strong>. Colunas obrigatórias: <code>codigo_barras</code> e <code>nome</code>.
              </div>
              <button
                type="button"
                onClick={downloadProductCsvTemplate}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-300 font-semibold text-slate-700 hover:bg-slate-100 shrink-0"
              >
                <Download className="w-3.5 h-3.5" /> Baixar Modelo
              </button>
            </div>

            <div>
              <input
                type="file"
                accept=".csv,text/csv"
                disabled={importing}
                onChange={handleFileChange}
                className="block w-full text-sm text-slate-600 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100"
              />
            </div>

            {importError && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">{importError}</div>}

            {parseInfo && !parseInfo.error && (
              <div className="space-y-3">
                <div className="text-xs sm:text-sm bg-emerald-50 border border-emerald-200 p-3 rounded-xl text-emerald-900 space-y-1">
                  <p>
                    Linhas lidas no CSV: <strong>{parseInfo.totalDataRows.toLocaleString('pt-BR')}</strong> • Válidas para envio:{' '}
                    <strong>{parsedItems.length.toLocaleString('pt-BR')}</strong>
                  </p>
                  {parseInfo.duplicateBarcodesInFile > 0 && (
                    <p className="text-amber-800">
                      Códigos de barras repetidos dentro da planilha: <strong>{parseInfo.duplicateBarcodesInFile.toLocaleString('pt-BR')}</strong> (serão consolidados automaticamente).
                    </p>
                  )}
                  {parseInfo.ignoredRows > 0 && (
                    <p className="text-red-700">
                      Linhas ignoradas por falta de código ou nome: <strong>{parseInfo.ignoredRows.toLocaleString('pt-BR')}</strong> ({parseInfo.ignoredSamples.join('; ')})
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Se o código de barras já existir no sistema:</label>
                  <select
                    value={importMode}
                    onChange={(e) => setImportMode(e.target.value as 'update' | 'skip')}
                    disabled={importing}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="update">Atualizar nome, marca, categoria e unidade (recomendado)</option>
                    <option value="skip">Manter o cadastro atual e importar somente novos códigos</option>
                  </select>
                </div>

                <div className="border rounded-xl overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 border-b text-slate-500">
                      <tr>
                        <th className="px-3 py-2">EAN/SKU</th>
                        <th className="px-3 py-2">Produto</th>
                        <th className="px-3 py-2">Marca</th>
                        <th className="px-3 py-2">Categoria</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {parsedItems.slice(0, 5).map((item, idx) => (
                        <tr key={idx}>
                          <td className="px-3 py-1.5 font-mono">{item.barcode}</td>
                          <td className="px-3 py-1.5 font-medium">{item.name}</td>
                          <td className="px-3 py-1.5">{item.brand}</td>
                          <td className="px-3 py-1.5">{item.category}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {importing && (
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-semibold text-slate-700">
                  <span>Importando no PostgreSQL...</span>
                  <span>
                    {progress.current.toLocaleString('pt-BR')} / {progress.total.toLocaleString('pt-BR')}
                  </span>
                </div>
                <div className="w-full bg-slate-200 rounded-full h-2.5 overflow-hidden">
                  <div
                    className="bg-emerald-600 h-2.5 transition-all"
                    style={{ width: `${progress.total ? (progress.current / progress.total) * 100 : 0}%` }}
                  />
                </div>
              </div>
            )}

            {importSummary && (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 space-y-1">
                <p className="font-bold">Importação concluída!</p>
                <p>
                  Novos inseridos: <strong>{importSummary.inserted.toLocaleString('pt-BR')}</strong> • Atualizados:{' '}
                  <strong>{importSummary.updated.toLocaleString('pt-BR')}</strong> • Ignorados/Duplicados:{' '}
                  <strong>{importSummary.skipped.toLocaleString('pt-BR')}</strong>
                </p>
                <p className="text-xs">Total ativo agora no catálogo: <strong>{totalProducts.toLocaleString('pt-BR')}</strong> produtos.</p>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" disabled={importing} onClick={() => setShowImport(false)} className="px-4 py-2 text-sm rounded-lg border border-slate-300">
                Fechar
              </button>
              {parsedItems.length > 0 && (
                <button
                  type="button"
                  disabled={importing}
                  onClick={handleRunImport}
                  className="px-5 py-2 text-sm rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-50"
                >
                  {importing ? 'Importando...' : `Importar ${parsedItems.length.toLocaleString('pt-BR')} itens`}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
        <input
          type="text"
          placeholder="Pesquisar produto por nome, marca ou código..."
          value={search}
          onChange={(e) => {
            setPage(1);
            setSearch(e.target.value);
          }}
          className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
        />
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">EAN / SKU</th>
              <th className="px-4 py-3">Produto</th>
              <th className="px-4 py-3">Marca</th>
              <th className="px-4 py-3">Categoria</th>
              <th className="px-4 py-3">Alerta</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {products.map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-3 font-mono text-xs">{p.barcode}</td>
                <td className="px-4 py-3 font-semibold text-slate-800">{p.name}</td>
                <td className="px-4 py-3">{p.brand}</td>
                <td className="px-4 py-3">{p.category}</td>
                <td className="px-4 py-3">{p.alert_days_before} dias</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-sm text-slate-600">
          <span>
            Página <strong>{page}</strong> de <strong>{totalPages}</strong> ({totalProducts.toLocaleString('pt-BR')} itens)
          </span>
          <div className="flex gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border bg-white disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" /> Anterior
            </button>
            <button
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border bg-white disabled:opacity-40"
            >
              Próxima <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={(code) => {
          setForm((prev) => ({ ...prev, barcode: code }));
          setScannerOpen(false);
        }}
        title="Escanear Código do Novo Produto"
      />
    </div>
  );
}
