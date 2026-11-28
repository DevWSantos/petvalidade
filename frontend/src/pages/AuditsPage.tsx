import React, { useEffect, useState } from 'react';
import { ClipboardCheck, ShieldAlert } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../services/api';
import { Batch, InventoryAudit, SystemAuditLog } from '../types';

export function AuditsPage() {
  const { user } = useAuth();
  const canViewLogs = user?.role === 'ADMIN' || user?.role === 'LEADER';

  const [batches, setBatches] = useState<Batch[]>([]);
  const [audits, setAudits] = useState<InventoryAudit[]>([]);
  const [logs, setLogs] = useState<SystemAuditLog[]>([]);
  const [tab, setTab] = useState<'perform' | 'history' | 'logs'>('perform');

  const [batchId, setBatchId] = useState('');
  const [countedQuantity, setCountedQuantity] = useState(0);
  const [actionTaken, setActionTaken] = useState('CONFIRMED');
  const [observations, setObservations] = useState('');
  const [feedback, setFeedback] = useState('');

  const load = async () => {
    const bRes = await api.get<Batch[]>('/batches');
    setBatches(bRes.data);
    if (canViewLogs) {
      const [aRes, lRes] = await Promise.all([api.get<InventoryAudit[]>('/audits'), api.get<SystemAuditLog[]>('/audit-logs')]);
      setAudits(aRes.data);
      setLogs(lRes.data);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleAuditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback('');
    await api.post('/audits', {
      batch_id: batchId,
      counted_quantity: Number(countedQuantity),
      action_taken: actionTaken,
      observations: observations || undefined
    });
    setFeedback('Conferência de auditoria registrada e estoque atualizado!');
    setObservations('');
    await load();
  };

  return (
    <div className="space-y-5">
      <h2 className="text-2xl font-bold text-slate-900">Controle de Auditoria</h2>

      <div className="flex gap-2 border-b border-slate-200 pb-2">
        <button onClick={() => setTab('perform')} className={`px-4 py-2 rounded-lg text-sm font-semibold ${tab === 'perform' ? 'bg-emerald-600 text-white' : 'bg-white text-slate-600 border'}`}>
          Conferir Gôndola
        </button>
        {canViewLogs && (
          <>
            <button onClick={() => setTab('history')} className={`px-4 py-2 rounded-lg text-sm font-semibold ${tab === 'history' ? 'bg-emerald-600 text-white' : 'bg-white text-slate-600 border'}`}>
              Conferências Realizadas
            </button>
            <button onClick={() => setTab('logs')} className={`px-4 py-2 rounded-lg text-sm font-semibold ${tab === 'logs' ? 'bg-emerald-600 text-white' : 'bg-white text-slate-600 border'}`}>
              Logs de Sistema (LGPD)
            </button>
          </>
        )}
      </div>

      {tab === 'perform' && (
        <form onSubmit={handleAuditSubmit} className="bg-white p-5 rounded-2xl border border-slate-200 space-y-4 max-w-2xl">
          <div className="flex items-center gap-2 text-slate-800 font-bold">
            <ClipboardCheck className="w-5 h-5 text-emerald-600" /> Nova Conferência Física
          </div>
          {feedback && <div className="p-3 bg-emerald-50 text-emerald-800 text-sm rounded-lg">{feedback}</div>}

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Selecione o Lote *</label>
            <select
              required
              value={batchId}
              onChange={(e) => {
                setBatchId(e.target.value);
                const found = batches.find((b) => b.id === e.target.value);
                if (found) setCountedQuantity(found.quantity);
              }}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Escolha um lote na gôndola...</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>{b.product_name} | Vence: {b.expiration_date} | Sistema: {b.quantity} {b.unit}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Quantidade Contada Física *</label>
              <input type="number" min={0} required value={countedQuantity} onChange={(e) => setCountedQuantity(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Ação Tomada *</label>
              <select value={actionTaken} onChange={(e) => setActionTaken(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                <option value="CONFIRMED">Confirmado sem avarias</option>
                <option value="ADJUSTED">Ajuste de quantidade</option>
                <option value="MARKED_PROMOTION">Movido para Promoção</option>
                <option value="REMOVED_EXPIRED">Retirado / Descartado por Vencimento</option>
              </select>
            </div>
          </div>

          <textarea placeholder="Observações da auditoria (opcional)" value={observations} onChange={(e) => setObservations(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" rows={2} />

          <button type="submit" className="px-5 py-2.5 bg-emerald-600 text-white text-sm font-semibold rounded-lg">Registrar Auditoria</button>
        </form>
      )}

      {tab === 'history' && canViewLogs && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b">
              <tr>
                <th className="px-4 py-3">Data</th>
                <th className="px-4 py-3">Produto / Validade</th>
                <th className="px-4 py-3">Auditor</th>
                <th className="px-4 py-3">Esperado / Contado</th>
                <th className="px-4 py-3">Divergência</th>
                <th className="px-4 py-3">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {audits.map((a) => (
                <tr key={a.id}>
                  <td className="px-4 py-3 text-xs">{new Date(a.audited_at).toLocaleString('pt-BR')}</td>
                  <td className="px-4 py-3"><div className="font-semibold">{a.product_name}</div><div className="text-xs text-slate-500">{a.expiration_date}</div></td>
                  <td className="px-4 py-3">{a.audited_by_name}</td>
                  <td className="px-4 py-3">{a.expected_quantity} → <strong>{a.counted_quantity}</strong></td>
                  <td className={`px-4 py-3 font-bold ${a.divergence !== 0 ? 'text-red-600' : 'text-emerald-600'}`}>{a.divergence > 0 ? `+${a.divergence}` : a.divergence}</td>
                  <td className="px-4 py-3 text-xs">{a.action_taken}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'logs' && canViewLogs && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
          <div className="p-4 border-b flex items-center gap-2 text-xs text-slate-600 bg-slate-50">
            <ShieldAlert className="w-4 h-4 text-blue-600" />
            Registro imutável para conformidade de auditoria e LGPD.
          </div>
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 uppercase text-slate-500 border-b">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Profissional</th>
                <th className="px-4 py-3">Ação</th>
                <th className="px-4 py-3">Entidade</th>
                <th className="px-4 py-3">IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-2.5">{new Date(l.created_at).toLocaleString('pt-BR')}</td>
                  <td className="px-4 py-2.5 font-semibold">{l.user_snapshot}</td>
                  <td className="px-4 py-2.5 font-mono">{l.action}</td>
                  <td className="px-4 py-2.5">{l.entity_type}</td>
                  <td className="px-4 py-2.5 font-mono">{l.ip_address}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
