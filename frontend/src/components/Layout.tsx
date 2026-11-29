import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  CalendarClock,
  ClipboardCheck,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Package,
  PawPrint,
  ShieldCheck,
  Users
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { InstallPwaBanner } from './InstallPwaBanner';

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, logout, acceptLgpd } = useAuth();
  const location = useLocation();

  const navItems = [
    { to: '/', label: 'Painel', icon: LayoutDashboard, roles: ['ADMIN', 'LEADER', 'COLLABORATOR'] },
    { to: '/batches', label: 'Validades', icon: CalendarClock, roles: ['ADMIN', 'LEADER', 'COLLABORATOR'] },
    { to: '/products', label: 'Produtos', icon: Package, roles: ['ADMIN', 'LEADER', 'COLLABORATOR'] },
    { to: '/audits', label: 'Auditoria', icon: ClipboardCheck, roles: ['ADMIN', 'LEADER', 'COLLABORATOR'] },
    { to: '/reports', label: 'Relatórios', icon: FileSpreadsheet, roles: ['ADMIN', 'LEADER'] },
    { to: '/users', label: 'Equipe', icon: Users, roles: ['ADMIN'] }
  ].filter((item) => user && item.roles.includes(user.role));

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-slate-50">
      <aside className="no-print hidden md:flex md:w-64 md:flex-col bg-slate-900 text-white">
        <div className="p-5 flex items-center gap-3 border-b border-slate-800">
          <div className="bg-emerald-500 p-2 rounded-xl">
            <PawPrint className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="font-bold text-lg leading-tight">PetValidade</h1>
            <p className="text-xs text-slate-400">Controle & Auditoria</p>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition ${
                  active ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="w-5 h-5" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800">
          <div className="mb-3">
            <p className="text-sm font-semibold truncate">{user?.name}</p>
            <p className="text-xs text-slate-400">
              {user?.registration_code} • {user?.role}
            </p>
          </div>
          <button
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-slate-800 hover:bg-red-600 text-xs font-medium transition"
          >
            <LogOut className="w-4 h-4" /> Sair
          </button>
        </div>
      </aside>

      <header className="no-print md:hidden bg-slate-900 text-white px-4 py-3 flex items-center justify-between sticky top-0 z-20">
        <div className="flex items-center gap-2">
          <PawPrint className="w-5 h-5 text-emerald-400" />
          <span className="font-bold">PetValidade</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-300">{user?.registration_code}</span>
          <button onClick={logout} aria-label="Sair" className="p-1.5 rounded bg-slate-800">
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      <main className="flex-1 p-4 md:p-8 pb-24 md:pb-8 max-w-7xl w-full mx-auto">
        <InstallPwaBanner />
        {user && !user.lgpd_consent_at && (
          <div className="no-print mb-5 p-4 rounded-xl bg-blue-50 border border-blue-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-6 h-6 text-blue-600 shrink-0 mt-0.5" />
              <div className="text-sm text-blue-900">
                <strong>Aviso de Privacidade (LGPD):</strong> Seus registros de acesso e operações de estoque são armazenados para fins de auditoria interna e segurança operacional.
              </div>
            </div>
            <button
              onClick={acceptLgpd}
              className="px-4 py-2 bg-blue-600 text-white text-xs font-semibold rounded-lg hover:bg-blue-700 shrink-0"
            >
              Ciente e Concordo
            </button>
          </div>
        )}
        {children}
      </main>

      <nav className="no-print md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 flex justify-around py-2 z-20">
        {navItems.slice(0, 5).map((item) => {
          const Icon = item.icon;
          const active = location.pathname === item.to;
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`flex flex-col items-center text-[11px] font-medium px-2 py-1 ${
                active ? 'text-emerald-600' : 'text-slate-500'
              }`}
            >
              <Icon className="w-5 h-5 mb-0.5" />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
