import { useEffect, useState } from 'react';
import { AlertOctagon, BarChart3, Download, Minus, Printer, TrendingDown, TrendingUp } from 'lucide-react';
import { UrgencyBadge } from '../components/UrgencyBadge';
import { api } from '../services/api';
import { Batch, BatchStatus, MonthMetricComparison, ReportAnalytics, UrgencyLevel } from '../types';

const URGENCY_META: Record<UrgencyLevel, { label: string; color: string; bg: string }> = {
  EXPIRED: { label: 'Vencido (<0d)', color: '#dc2626', bg: 'bg-red-500' },
  CRITICAL: { label: 'Crítico (0–30d)', color: '#ea580c', bg: 'bg-orange-500' },
  WARNING: { label: 'Atenção (31–120d)', color: '#d97706', bg: 'bg-amber-500' },
  SAFE: { label: 'Seguro (>120d)', color: '#059669', bg: 'bg-emerald-600' }
};

const STATUS_LABEL: Record<BatchStatus, string> = {
  ACTIVE: 'Ativo na Gôndola',
  PROMOTION: 'Em Promoção',
  REMOVED: 'Baixado / Vendido',
  EXPIRED_DISCARDED: 'Descartado (Vencido)'
};

function DeltaBadge({ metric, invertGood = false }: { metric: MonthMetricComparison; invertGood?: boolean }) {
  if (metric.changePercent === null) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-100 text-blue-800">
        Novo no mês
      </span>
    );
  }
  if (metric.changePercent === 0) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600">
        <Minus className="w-3 h-3" /> 0%
      </span>
    );
  }

  const isUp = metric.changePercent > 0;
  const isPositiveOutcome = invertGood ? !isUp : isUp;
  const classes = isPositiveOutcome ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800';

  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${classes}`}>
      {isUp ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
      {isUp ? `+${metric.changePercent}%` : `${metric.changePercent}%`}
    </span>
  );
}

export function ReportsPage() {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [category, setCategory] = useState('');
  const [urgency, setUrgency] = useState('');

  const [analytics, setAnalytics] = useState<ReportAnalytics | null>(null);
  const [items, setItems] = useState<Batch[]>([]);
  const [totalUnits, setTotalUnits] = useState(0);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    setLoading(true);
    try {
      const [anRes, repRes] = await Promise.all([
        api.get<ReportAnalytics>('/reports/analytics', {
          params: { month, category: category || undefined }
        }),
        api.get<{ items: Batch[]; totalUnits: number }>('/reports/expirations', {
          params: { urgency: urgency || undefined, category: category || undefined }
        })
      ]);
      setAnalytics(anRes.data);
      setItems(repRes.data.items);
      setTotalUnits(repRes.data.totalUnits);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [month, category, urgency]);

  const handleDownloadCsv = async () => {
    const res = await api.get('/reports/expirations', {
      params: { urgency: urgency || undefined, category: category || undefined, format: 'csv' },
      responseType: 'blob'
    });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `relatorio-validade-${month}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleDownloadBreakageCsv = () => {
    if (!analytics) return;
    const header = [
      'Posicao',
      'EAN',
      'Produto',
      'Marca',
      'Categoria',
      'Unidade',
      `Vencimento_Descarte_${analytics.month}`,
      `Falta_Auditoria_${analytics.month}`,
      `Total_Quebra_${analytics.month}`,
      `Total_Quebra_${analytics.previousMonth}`,
      'Variacao_MoM_Percent',
      'Participacao_Quebra_Percent'
    ].join(';');

    const esc = (v: string | number | null) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = analytics.breakageRanking.map((r, i) =>
      [
        esc(i + 1),
        esc(r.barcode),
        esc(r.productName),
        esc(r.brand),
        esc(r.category),
        esc(r.unit),
        esc(r.currentExpiredUnits),
        esc(r.currentDivergenceUnits),
        esc(r.currentTotalUnits),
        esc(r.previousTotalUnits),
        esc(r.changePercent === null ? 'Novo' : `${r.changePercent}%`),
        esc(`${r.sharePercent}%`)
      ].join(';')
    );

    const blob = new Blob(['\uFEFF' + [header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ranking-quebras-${month}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const maxTrendUnits = analytics ? Math.max(1, ...analytics.sixMonthTrend.map((m) => m.totalUnits)) : 1;
  const totalUrgencyUnits = analytics ? analytics.byUrgency.reduce((acc, u) => acc + u.units, 0) : 0;
  const donutRadius = 54;
  const donutCircumference = 2 * Math.PI * donutRadius;
  let accumulatedOffset = 0;

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-emerald-600" /> Relatórios Gerenciais & BI
          </h2>
          <p className="text-sm text-slate-500">
            Comparativo mensal, gráficos de distribuição, quebras por quantidade e ranking de perdas
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <input
            type="month"
            value={month}
            onChange={(e) => e.target.value && setMonth(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white font-medium"
          />
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white">
            <option value="">Todas as Categorias</option>
            {(analytics?.categories || []).map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select value={urgency} onChange={(e) => setUrgency(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white">
            <option value="">Todas as Urgências</option>
            <option value="EXPIRED">Vencidos (&lt;0d)</option>
            <option value="CRITICAL">Críticos (0–30d)</option>
            <option value="WARNING">Atenção (31–120d)</option>
            <option value="SAFE">Seguros (&gt;120d)</option>
          </select>
          <button onClick={handleDownloadCsv} className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-sm font-semibold">
            <Download className="w-4 h-4" /> CSV Lotes
          </button>
          <button onClick={() => window.print()} className="inline-flex items-center gap-2 bg-slate-800 hover:bg-slate-700 text-white px-4 py-2 rounded-xl text-sm font-semibold">
            <Printer className="w-4 h-4" /> Imprimir / PDF
          </button>
        </div>
      </div>

      <div className="hidden print:block border-b pb-3">
        <h1 className="text-xl font-bold">PetValidade — Relatório Executivo ({month})</h1>
        <p className="text-xs text-slate-600">Categoria: {category || 'Todas'} • Comparado com: {analytics?.previousMonth}</p>
      </div>

      {loading && !analytics ? (
        <p className="text-sm text-slate-500">Calculando indicadores...</p>
      ) : analytics && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase text-slate-500">Vencendo em {analytics.month}</span>
                <DeltaBadge metric={analytics.comparison.expiringUnits} invertGood />
              </div>
              <p className="text-2xl font-bold text-slate-900">
                {analytics.comparison.expiringUnits.current.toLocaleString('pt-BR')} <span className="text-sm font-normal text-slate-500">un.</span>
              </p>
              <p className="text-xs text-slate-500">
                Mês anterior ({analytics.previousMonth}): <strong>{analytics.comparison.expiringUnits.previous.toLocaleString('pt-BR')}</strong> un. ({analytics.comparison.expiringBatches.current} lotes)
              </p>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase text-slate-500">Quebra Total ({analytics.month})</span>
                <DeltaBadge metric={analytics.comparison.totalBreakageUnits} invertGood />
              </div>
              <p className="text-2xl font-bold text-red-600">
                {analytics.comparison.totalBreakageUnits.current.toLocaleString('pt-BR')} <span className="text-sm font-normal text-slate-500">un. perdidas</span>
              </p>
              <p className="text-xs text-slate-500">
                Mês anterior ({analytics.previousMonth}): <strong>{analytics.comparison.totalBreakageUnits.previous.toLocaleString('pt-BR')}</strong> un.
              </p>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase text-slate-500">Lançados vs Promoção</span>
                <DeltaBadge metric={analytics.comparison.registeredUnits} />
              </div>
              <div className="flex items-baseline gap-3">
                <p className="text-2xl font-bold text-slate-900">
                  {analytics.comparison.registeredUnits.current} <span className="text-xs font-normal text-slate-500">lanç.</span>
                </p>
                <span className="text-slate-300">/</span>
                <p className="text-2xl font-bold text-amber-600">
                  {analytics.comparison.promotionUnits.current} <span className="text-xs font-normal">promo</span>
                </p>
              </div>
              <p className="text-xs text-slate-500">
                Anterior: {analytics.comparison.registeredUnits.previous} lanç. / {analytics.comparison.promotionUnits.previous} promo
              </p>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase text-slate-500">Auditorias Físicas</span>
                <DeltaBadge metric={analytics.comparison.auditsCount} />
              </div>
              <p className="text-2xl font-bold text-slate-900">
                {analytics.comparison.auditsCount.current} <span className="text-sm font-normal text-slate-500">conferências</span>
              </p>
              <p className="text-xs text-slate-500">
                Divergência somada: <strong>{analytics.comparison.auditDivergenceUnits.current}</strong> un. (ant.: {analytics.comparison.auditDivergenceUnits.previous})
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-slate-800">Evolução de Vencimentos (Últimos 6 Meses)</h3>
                  <p className="text-xs text-slate-500">Volume de unidades por mês de vencimento e variação % mês a mês</p>
                </div>
                <div className="flex flex-wrap gap-3 text-[11px] font-medium text-slate-600">
                  <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> Ativos</span>
                  <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-amber-500" /> Promoção</span>
                  <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-red-500" /> Descartados</span>
                </div>
              </div>

              <div className="grid grid-cols-6 gap-2 sm:gap-4 items-end h-56 pt-6 border-b border-slate-200 pb-2">
                {analytics.sixMonthTrend.map((m) => {
                  const totalH = Math.round((m.totalUnits / maxTrendUnits) * 140);
                  const activeH = m.totalUnits > 0 ? Math.round((m.activeUnits / m.totalUnits) * totalH) : 0;
                  const promoH = m.totalUnits > 0 ? Math.round((m.promotionUnits / m.totalUnits) * totalH) : 0;
                  const discH = Math.max(0, totalH - activeH - promoH);
                  const isSelected = m.month === analytics.month;

                  return (
                    <div key={m.month} className="flex flex-col items-center justify-end h-full">
                      <span className="text-[11px] font-bold text-slate-700 mb-1">{m.totalUnits.toLocaleString('pt-BR')}</span>
                      <div
                        className={`w-full max-w-[44px] flex flex-col-reverse rounded-t-md overflow-hidden transition-all ${
                          isSelected ? 'ring-2 ring-slate-900 ring-offset-1' : ''
                        }`}
                        style={{ height: `${Math.max(totalH, m.totalUnits > 0 ? 6 : 2)}px` }}
                      >
                        {activeH > 0 && <div className="bg-emerald-500 w-full" style={{ height: `${activeH}px` }} />}
                        {promoH > 0 && <div className="bg-amber-500 w-full" style={{ height: `${promoH}px` }} />}
                        {discH > 0 && <div className="bg-red-500 w-full" style={{ height: `${discH}px` }} />}
                        {m.totalUnits === 0 && <div className="bg-slate-200 w-full h-full" />}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-6 gap-2 sm:gap-4 text-center">
                {analytics.sixMonthTrend.map((m) => (
                  <div key={m.month} className="space-y-1">
                    <p className={`text-xs font-semibold ${m.month === analytics.month ? 'text-emerald-700 underline' : 'text-slate-700'}`}>{m.label}</p>
                    <p className="text-[10px] text-slate-400">{m.totalBatches} lotes</p>
                    <div className="text-[10px] font-bold">
                      {m.momChangePercent === null ? (
                        <span className="text-slate-400">—</span>
                      ) : m.momChangePercent > 0 ? (
                        <span className="text-red-600">+{m.momChangePercent}%</span>
                      ) : m.momChangePercent < 0 ? (
                        <span className="text-emerald-600">{m.momChangePercent}%</span>
                      ) : (
                        <span className="text-slate-500">0%</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between space-y-4">
              <div>
                <h3 className="font-bold text-slate-800">Distribuição do Estoque</h3>
                <p className="text-xs text-slate-500">Quebra atual por janela de validade</p>
              </div>

              <div className="flex items-center justify-center">
                <div className="relative w-40 h-40">
                  <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
                    <circle cx="70" cy="70" r={donutRadius} fill="none" stroke="#e2e8f0" strokeWidth="18" />
                    {totalUrgencyUnits > 0 &&
                      analytics.byUrgency.map((item) => {
                        const segmentLength = (item.units / totalUrgencyUnits) * donutCircumference;
                        const strokeDasharray = `${segmentLength} ${donutCircumference - segmentLength}`;
                        const strokeDashoffset = -accumulatedOffset;
                        accumulatedOffset += segmentLength;
                        if (item.units === 0) return null;
                        return (
                          <circle
                            key={item.urgency}
                            cx="70"
                            cy="70"
                            r={donutRadius}
                            fill="none"
                            stroke={URGENCY_META[item.urgency].color}
                            strokeWidth="18"
                            strokeDasharray={strokeDasharray}
                            strokeDashoffset={strokeDashoffset}
                          />
                        );
                      })}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-2xl font-bold text-slate-900">{totalUrgencyUnits.toLocaleString('pt-BR')}</span>
                    <span className="text-[11px] text-slate-500">unidades</span>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                {analytics.byUrgency.map((u) => (
                  <div key={u.urgency} className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-2 text-slate-700 font-medium">
                      <span className={`w-2.5 h-2.5 rounded-full ${URGENCY_META[u.urgency].bg}`} />
                      {URGENCY_META[u.urgency].label}
                    </span>
                    <span className="text-slate-900 font-semibold">
                      {u.units.toLocaleString('pt-BR')} un. <span className="text-slate-400">({u.percentOfUnits}%)</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-red-200 shadow-sm p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b pb-3">
              <div>
                <h3 className="font-bold text-slate-900 flex items-center gap-2">
                  <AlertOctagon className="w-5 h-5 text-red-600" />
                  Ranking de Itens com Maior Quebra ({analytics.month} vs {analytics.previousMonth})
                </h3>
                <p className="text-xs text-slate-500">
                  Soma de perdas por vencimento/descarte e faltas identificadas na auditoria física
                </p>
              </div>
              {analytics.breakageRanking.length > 0 && (
                <button
                  type="button"
                  onClick={handleDownloadBreakageCsv}
                  className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 self-start"
                >
                  <Download className="w-3.5 h-3.5" /> Exportar Ranking CSV
                </button>
              )}
            </div>

            {analytics.breakageRanking.length === 0 ? (
              <p className="text-sm text-slate-500 py-2">
                Nenhuma quebra por vencimento ou divergência negativa registrada entre {analytics.previousMonth} e {analytics.month}.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b">
                    <tr>
                      <th className="px-3 py-2.5">#</th>
                      <th className="px-3 py-2.5">Produto</th>
                      <th className="px-3 py-2.5">Venc./Descarte</th>
                      <th className="px-3 py-2.5">Falta Auditoria</th>
                      <th className="px-3 py-2.5">Quebra {analytics.month}</th>
                      <th className="px-3 py-2.5">Mês Ant. ({analytics.previousMonth})</th>
                      <th className="px-3 py-2.5">Variação %</th>
                      <th className="px-3 py-2.5">% da Quebra</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {analytics.breakageRanking.map((item, idx) => (
                      <tr key={item.productId} className="hover:bg-slate-50">
                        <td className="px-3 py-2.5 font-bold text-slate-500">#{idx + 1}</td>
                        <td className="px-3 py-2.5">
                          <p className="font-semibold text-slate-900">{item.productName}</p>
                          <p className="text-[11px] text-slate-500">EAN: {item.barcode} • {item.brand} • {item.category}</p>
                        </td>
                        <td className="px-3 py-2.5 text-red-600 font-medium">{item.currentExpiredUnits} {item.unit}</td>
                        <td className="px-3 py-2.5 text-orange-600 font-medium">{item.currentDivergenceUnits} {item.unit}</td>
                        <td className="px-3 py-2.5 font-bold text-slate-900">{item.currentTotalUnits} {item.unit}</td>
                        <td className="px-3 py-2.5 text-slate-600">{item.previousTotalUnits} {item.unit}</td>
                        <td className="px-3 py-2.5">
                          <DeltaBadge
                            metric={{ current: item.currentTotalUnits, previous: item.previousTotalUnits, changePercent: item.changePercent }}
                            invertGood
                          />
                        </td>
                        <td className="px-3 py-2.5 w-36">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 bg-slate-100 rounded-full h-2 overflow-hidden">
                              <div className="bg-red-500 h-2" style={{ width: `${item.sharePercent}%` }} />
                            </div>
                            <span className="text-xs font-semibold w-11 text-right">{item.sharePercent}%</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
            <h3 className="font-bold text-slate-800">Quebra Detalhada por Categoria</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b">
                  <tr>
                    <th className="px-3 py-2.5">Categoria</th>
                    <th className="px-3 py-2.5">Lotes</th>
                    <th className="px-3 py-2.5">Total Un.</th>
                    <th className="px-3 py-2.5 text-red-700">Vencido</th>
                    <th className="px-3 py-2.5 text-orange-700">Crítico ≤30d</th>
                    <th className="px-3 py-2.5 text-amber-700">Atenção</th>
                    <th className="px-3 py-2.5 text-emerald-700">Seguro</th>
                    <th className="px-3 py-2.5">% Participação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {analytics.byCategory.map((c) => (
                    <tr key={c.category}>
                      <td className="px-3 py-2.5 font-semibold text-slate-800">{c.category}</td>
                      <td className="px-3 py-2.5">{c.batches}</td>
                      <td className="px-3 py-2.5 font-bold">{c.totalUnits.toLocaleString('pt-BR')}</td>
                      <td className="px-3 py-2.5 text-red-600 font-semibold">{c.expiredUnits}</td>
                      <td className="px-3 py-2.5 text-orange-600 font-semibold">{c.criticalUnits}</td>
                      <td className="px-3 py-2.5 text-amber-600">{c.warningUnits}</td>
                      <td className="px-3 py-2.5 text-emerald-600">{c.safeUnits}</td>
                      <td className="px-3 py-2.5 w-44">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 bg-slate-100 rounded-full h-2 overflow-hidden">
                            <div className="bg-emerald-600 h-2" style={{ width: `${c.percentOfUnits}%` }} />
                          </div>
                          <span className="text-xs font-semibold w-11 text-right">{c.percentOfUnits}%</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3">
              <h3 className="font-bold text-slate-800">Quebra por Status de Operação</h3>
              <div className="space-y-3">
                {analytics.byStatus.map((s) => (
                  <div key={s.status} className="space-y-1">
                    <div className="flex justify-between text-xs font-medium">
                      <span>{STATUS_LABEL[s.status]} ({s.batches} lotes)</span>
                      <strong>{s.units.toLocaleString('pt-BR')} un. ({s.percentOfUnits}%)</strong>
                    </div>
                    <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                      <div className="bg-slate-800 h-2" style={{ width: `${s.percentOfUnits}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3">
              <h3 className="font-bold text-slate-800">Corredores com Maior Prioridade (≤30d)</h3>
              <div className="divide-y divide-slate-100 text-sm">
                {analytics.byLocation.length === 0 ? (
                  <p className="text-xs text-slate-500">Sem lotes registrados.</p>
                ) : (
                  analytics.byLocation.map((loc) => (
                    <div key={loc.location} className="py-2 flex items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-slate-800">{loc.location}</p>
                        <p className="text-xs text-slate-500">{loc.batches} lotes • {loc.totalUnits.toLocaleString('pt-BR')} un. totais</p>
                      </div>
                      <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                        loc.urgentUnits > 0 ? 'bg-orange-100 text-orange-800' : 'bg-emerald-100 text-emerald-800'
                      }`}>
                        {loc.urgentUnits} urgentes
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
        <div className="mb-4 pb-3 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm text-slate-600">
          <h3 className="font-bold text-slate-800 text-base">Detalhamento por Lote</h3>
          <div className="flex gap-4">
            <span>Registros: <strong>{items.length}</strong></span>
            <span>Soma de itens: <strong>{totalUnits.toLocaleString('pt-BR')}</strong> un.</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b">
              <tr>
                <th className="px-3 py-2.5">EAN</th>
                <th className="px-3 py-2.5">Produto</th>
                <th className="px-3 py-2.5">Categoria</th>
                <th className="px-3 py-2.5">Local</th>
                <th className="px-3 py-2.5">Qtd</th>
                <th className="px-3 py-2.5">Vencimento</th>
                <th className="px-3 py-2.5">Situação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item) => (
                <tr key={item.id}>
                  <td className="px-3 py-2.5 font-mono text-xs">{item.barcode}</td>
                  <td className="px-3 py-2.5 font-medium">{item.product_name}</td>
                  <td className="px-3 py-2.5 text-xs">{item.category}</td>
                  <td className="px-3 py-2.5 text-xs">{item.aisle_location}</td>
                  <td className="px-3 py-2.5 font-bold">{item.quantity} {item.unit}</td>
                  <td className="px-3 py-2.5 font-mono text-xs">{item.expiration_date}</td>
                  <td className="px-3 py-2.5"><UrgencyBadge level={item.urgency_level} days={item.days_remaining} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
