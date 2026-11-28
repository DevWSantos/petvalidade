import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Clock, PlusCircle, XOctagon } from 'lucide-react';
import { UrgencyBadge } from '../components/UrgencyBadge';
import { api } from '../services/api';
import { DashboardData } from '../types';

export function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get<DashboardData>('/batches/dashboard')
      .then((res) => setData(res.data))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <p className="text-slate-500">Carregando painel...</p>;
  if (!data) return null;

  const cards = [
    { label: 'Vencidos', value: data.summary.expired, icon: XOctagon, color: 'text-red-600 bg-red-50 border-red-200' },
    { label: 'Críticos (≤30d)', value: data.summary.critical, icon: AlertTriangle, color: 'text-orange-600 bg-orange-50 border-orange-200' },
    { label: 'Atenção (31-120d)', value: data.summary.warning, icon: Clock, color: 'text-amber-600 bg-amber-50 border-amber-200' },
    { label: 'Seguros (>120d)', value: data.summary.safe, icon: CheckCircle2, color: 'text-emerald-600 bg-emerald-50 border-emerald-200' }
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Painel Operacional</h2>
          <p className="text-sm text-slate-500">
            Total monitorado na loja: <strong>{data.summary.totalUnits}</strong> unidades ativas
          </p>
        </div>
        <Link
          to="/batches"
          className="inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl text-sm font-semibold shadow-sm"
        >
          <PlusCircle className="w-4 h-4" /> Lançar Validade
        </Link>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className={`p-4 rounded-2xl border ${c.color}`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide">{c.label}</span>
                <Icon className="w-5 h-5" />
              </div>
              <p className="text-3xl font-bold mt-2">{c.value}</p>
            </div>
          );
        })}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="font-bold text-slate-800">Ação Prioritária (Vencidos e Críticos ≤30d)</h3>
          <Link to="/batches" className="text-xs font-semibold text-emerald-600 hover:underline">
            Ver todos
          </Link>
        </div>
        {data.urgentBatches.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">Nenhum lote vencido ou crítico no momento.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {data.urgentBatches.map((b) => (
              <div key={b.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-slate-900 text-sm">{b.product_name}</p>
                  <p className="text-xs text-slate-500">
                    EAN: {b.barcode} • {b.aisle_location} • Qtd: <strong>{b.quantity} {b.unit}</strong>
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs font-mono text-slate-600">{b.expiration_date}</span>
                  <UrgencyBadge level={b.urgency_level} days={b.days_remaining} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
