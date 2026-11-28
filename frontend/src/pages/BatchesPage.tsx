import React, { useEffect, useState } from 'react';
import { Camera, Check, Plus, Search, X } from 'lucide-react';
import { BarcodeScannerModal } from '../components/BarcodeScannerModal';
import { UrgencyBadge } from '../components/UrgencyBadge';
import { api } from '../services/api';
import { Batch, Product } from '../types';

interface PaginatedProductsResponse {
  items: Product[];
  total: number;
}

export function BatchesPage() {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [search, setSearch] = useState('');
  const [urgencyFilter, setUrgencyFilter] = useState('');
  const [showForm, setShowForm] = useState(false);

  const [barcodeLookup, setBarcodeLookup] = useState('');
  const [productQuery, setProductQuery] = useState('');
  const [productResults, setProductResults] = useState<Product[]>([]);
  const [productTotalCount, setProductTotalCount] = useState(0);
  const [searchingProducts, setSearchingProducts] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  const [expirationDate, setExpirationDate] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [aisleLocation, setAisleLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [scannerMode, setScannerMode] = useState<'form' | 'search' | null>(null);

  const [duplicateConflict, setDuplicateConflict] = useState<{
    batchId: string;
    currentQty: number;
    message: string;
  } | null>(null);

  const loadBatches = async () => {
    const bRes = await api.get<Batch[]>('/batches', {
      params: { search: search || undefined, urgency: urgencyFilter || undefined }
    });
    setBatches(bRes.data);
  };

  useEffect(() => {
    loadBatches();
  }, [search, urgencyFilter]);

  useEffect(() => {
    if (!showForm || selectedProduct) return;
    const timer = setTimeout(async () => {
      setSearchingProducts(true);
      try {
        const res = await api.get<PaginatedProductsResponse>('/products', {
          params: { search: productQuery.trim() || undefined, page: 1, limit: 30 }
        });
        setProductResults(res.data.items);
        setProductTotalCount(res.data.total);
      } finally {
        setSearchingProducts(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [showForm, productQuery, selectedProduct]);

  const lookupProductByBarcode = async (code: string) => {
    const clean = code.trim();
    if (!clean) return;
    setError('');
    try {
      const res = await api.get<Product>(`/products/barcode/${clean}`);
      setSelectedProduct(res.data);
      setProductQuery('');
    } catch {
      setError(`Código "${clean}" não encontrado. Cadastre o produto primeiro na aba Produtos.`);
    }
  };

  const handleBarcodeDetected = (code: string) => {
    const mode = scannerMode;
    setScannerMode(null);
    if (mode === 'form') {
      setBarcodeLookup(code);
      lookupProductByBarcode(code);
    } else if (mode === 'search') {
      setSearch(code);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!selectedProduct) {
      setError('Selecione um produto na busca ou pelo código de barras.');
      return;
    }

    try {
      await api.post('/batches', {
        product_id: selectedProduct.id,
        expiration_date: expirationDate,
        quantity: Number(quantity),
        aisle_location: aisleLocation.trim() || undefined,
        notes: notes || undefined
      });
      setShowForm(false);
      setBarcodeLookup('');
      setSelectedProduct(null);
      setProductQuery('');
      setExpirationDate('');
      setQuantity(1);
      setAisleLocation('');
      setNotes('');
      await loadBatches();
    } catch (err: unknown) {
      const resp = (err as { response?: { status?: number; data?: { error?: string; details?: { existingBatch?: { id: string; quantity: number } } } } })?.response;
      if (resp?.status === 409 && resp.data?.details?.existingBatch) {
        setDuplicateConflict({
          batchId: resp.data.details.existingBatch.id,
          currentQty: resp.data.details.existingBatch.quantity,
          message: resp.data.error || 'Data de validade já cadastrada.'
        });
      } else {
        setError(resp?.data?.error || 'Erro ao registrar lote.');
      }
    }
  };

  const handleIncrementExisting = async () => {
    if (!duplicateConflict) return;
    await api.post(`/batches/${duplicateConflict.batchId}/increment`, { add_quantity: Number(quantity) });
    setDuplicateConflict(null);
    setShowForm(false);
    setSelectedProduct(null);
    setProductQuery('');
    setAisleLocation('');
    await loadBatches();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h2 className="text-2xl font-bold text-slate-900">Controle de Validades</h2>
        <button
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl text-sm font-semibold"
        >
          <Plus className="w-4 h-4" /> Novo Lote
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleCreate} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <h3 className="font-bold text-slate-800">Registrar Data de Validade</h3>
          {error && <div className="p-3 bg-red-50 text-red-700 text-sm rounded-lg">{error}</div>}

          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              placeholder="Bipar ou digitar código de barras exato..."
              value={barcodeLookup}
              onChange={(e) => setBarcodeLookup(e.target.value)}
              className="flex-1 min-w-[180px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button type="button" onClick={() => lookupProductByBarcode(barcodeLookup)} className="px-4 py-2 bg-slate-800 text-white text-sm rounded-lg hover:bg-slate-700">
              Buscar EAN
            </button>
            <button
              type="button"
              onClick={() => setScannerMode('form')}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 text-white text-sm font-semibold rounded-lg hover:bg-emerald-700"
            >
              <Camera className="w-4 h-4" /> Câmera
            </button>
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Produto *</label>
            {selectedProduct ? (
              <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-emerald-50 border border-emerald-300">
                <div className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-bold text-emerald-950">{selectedProduct.name}</p>
                    <p className="text-xs text-emerald-800">
                      EAN: {selectedProduct.barcode} • {selectedProduct.brand} • {selectedProduct.unit}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedProduct(null)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-100"
                >
                  <X className="w-3.5 h-3.5" /> Trocar
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Digite o nome, marca ou código para buscar em todo o catálogo..."
                    value={productQuery}
                    onChange={(e) => setProductQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div className="border border-slate-200 rounded-xl max-h-48 overflow-y-auto divide-y divide-slate-100 bg-slate-50">
                  <div className="px-3 py-1.5 text-[11px] text-slate-500 bg-slate-100 sticky top-0">
                    {searchingProducts
                      ? 'Buscando no catálogo...'
                      : `Exibindo ${productResults.length} de ${productTotalCount.toLocaleString('pt-BR')} produto(s) encontrado(s) — toque para selecionar`}
                  </div>
                  {productResults.length === 0 && !searchingProducts ? (
                    <p className="p-3 text-xs text-slate-500">Nenhum produto encontrado para "{productQuery}".</p>
                  ) : (
                    productResults.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setSelectedProduct(p);
                          setBarcodeLookup(p.barcode);
                        }}
                        className="w-full text-left px-3 py-2 hover:bg-emerald-50 transition flex items-center justify-between gap-2 bg-white"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-800 truncate">{p.name}</p>
                          <p className="text-[11px] text-slate-500">
                            EAN: {p.barcode} • {p.brand} • {p.category}
                          </p>
                        </div>
                        <span className="text-xs font-semibold text-emerald-600 shrink-0">Selecionar</span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Data de Vencimento *</label>
              <input type="date" required value={expirationDate} onChange={(e) => setExpirationDate(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Quantidade *</label>
              <input type="number" min={1} required value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Corredor / Gôndola (opcional)</label>
              <input type="text" placeholder="Ex: Corredor 2 - Prateleira B" value={aisleLocation} onChange={(e) => setAisleLocation(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>

          <input type="text" placeholder="Observações do lote (opcional)" value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 text-sm text-slate-600">Cancelar</button>
            <button type="submit" className="px-5 py-2 bg-emerald-600 text-white text-sm font-semibold rounded-lg">Salvar Lote</button>
          </div>
        </form>
      )}

      {duplicateConflict && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">
            <h4 className="font-bold text-lg text-amber-700">Validade Já Cadastrada</h4>
            <p className="text-sm text-slate-600">{duplicateConflict.message}</p>
            <p className="text-sm bg-slate-100 p-3 rounded-lg">
              Quantidade atual no lote: <strong>{duplicateConflict.currentQty}</strong>. Deseja somar <strong>+{quantity}</strong> unidade(s) ao lote existente?
            </p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setDuplicateConflict(null)} className="px-4 py-2 text-sm rounded-lg border border-slate-300">Cancelar</button>
              <button onClick={handleIncrementExisting} className="px-4 py-2 text-sm rounded-lg bg-emerald-600 text-white font-semibold">Somar ao Lote Existente</button>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="flex gap-2 flex-1">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input type="text" placeholder="Buscar por produto, código de barras ou corredor..." value={search} onChange={(e) => setSearch(e.target.value)} className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-sm bg-white" />
          </div>
          <button
            type="button"
            onClick={() => setScannerMode('search')}
            title="Filtrar lendo código pela câmera"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700"
          >
            <Camera className="w-4 h-4 text-emerald-600" />
            <span className="hidden sm:inline">Ler</span>
          </button>
        </div>
        <select value={urgencyFilter} onChange={(e) => setUrgencyFilter(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white">
          <option value="">Todas as Urgências</option>
          <option value="EXPIRED">Vencidos (&lt;0d)</option>
          <option value="CRITICAL">Críticos (0–30d)</option>
          <option value="WARNING">Atenção (31–120d)</option>
          <option value="SAFE">Seguros (&gt;120d)</option>
        </select>
      </div>

      <div className="grid gap-3">
        {batches.map((b) => (
          <div key={b.id} className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="font-bold text-slate-900">{b.product_name}</h4>
                <span className="text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-600">{b.category}</span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                EAN: {b.barcode} • {b.brand}
                {b.aisle_location && b.aisle_location !== 'Não informado' && (
                  <> • Local: <strong>{b.aisle_location}</strong></>
                )}
              </p>
            </div>
            <div className="flex items-center justify-between sm:justify-end gap-4">
              <div className="text-right">
                <p className="text-sm font-bold text-slate-800">{b.quantity} {b.unit}</p>
                <p className="text-xs font-mono text-slate-500">Vence: {b.expiration_date}</p>
              </div>
              <UrgencyBadge level={b.urgency_level} days={b.days_remaining} />
            </div>
          </div>
        ))}
      </div>

      <BarcodeScannerModal
        open={scannerMode !== null}
        onClose={() => setScannerMode(null)}
        onDetected={handleBarcodeDetected}
        title={scannerMode === 'form' ? 'Escanear Produto para Novo Lote' : 'Escanear Produto para Buscar'}
      />
    </div>
  );
}
