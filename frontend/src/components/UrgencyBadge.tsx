import { UrgencyLevel } from '../types';

const CONFIG: Record<UrgencyLevel, { label: string; classes: string }> = {
  EXPIRED: { label: 'Vencido', classes: 'bg-red-100 text-red-800 border-red-300' },
  CRITICAL: { label: 'Crítico (≤30d)', classes: 'bg-orange-100 text-orange-800 border-orange-300' },
  WARNING: { label: 'Atenção (31-120d)', classes: 'bg-amber-100 text-amber-800 border-amber-300' },
  SAFE: { label: 'Seguro (>120d)', classes: 'bg-emerald-100 text-emerald-800 border-emerald-300' }
};

export function UrgencyBadge({ level, days }: { level: UrgencyLevel; days: number }) {
  const cfg = CONFIG[level];
  const daysText = days < 0 ? `${Math.abs(days)}d atrás` : days === 0 ? 'Hoje' : `${days}d`;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.classes}`}>
      <span>{cfg.label}</span>
      <span className="opacity-75">({daysText})</span>
    </span>
  );
}
