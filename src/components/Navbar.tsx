import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { COMPANY_LOGO, COMPANY_NAME } from '../lib/constants';

export type AppView = 'home' | 'cancel' | 'admin';

interface NavbarProps {
  activeView: AppView;
  onNavigate: (view: AppView, sectionId?: string) => void;
}

export function Navbar({ activeView, onNavigate }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (view: AppView, sectionId?: string) => {
    setMobileOpen(false);
    onNavigate(view, sectionId);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zona 1: Marca (elemento único em uma linha) */}
        <button
          type="button"
          onClick={() => handleNav('home', 'inicio')}
          className="inline-flex items-center gap-2.5 font-display text-left text-base font-bold tracking-tight text-slate-950 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600 sm:text-lg"
        >
          <img
            src={COMPANY_LOGO}
            alt="Logo HD AR-CONDICIONADOS"
            referrerPolicy="no-referrer"
            className="h-9 w-9 rounded-lg object-cover border border-slate-200 shrink-0"
          />
          <span>{COMPANY_NAME}</span>
        </button>

        {/* Zona 2: Links de navegação (desktop) */}
        <nav
          aria-label="Navegação principal"
          className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600"
        >
          <button
            type="button"
            onClick={() => handleNav('home', 'servicos')}
            className="cursor-pointer whitespace-nowrap shrink-0 transition-colors hover:text-blue-700 hover:underline underline-offset-4"
          >
            Serviços
          </button>
          <button
            type="button"
            onClick={() => handleNav('home', 'sobre')}
            className="cursor-pointer whitespace-nowrap shrink-0 transition-colors hover:text-blue-700 hover:underline underline-offset-4"
          >
            Sobre
          </button>
          <button
            type="button"
            onClick={() => handleNav('home', 'faq')}
            className="cursor-pointer whitespace-nowrap shrink-0 transition-colors hover:text-blue-700 hover:underline underline-offset-4"
          >
            Dúvidas
          </button>
          <button
            type="button"
            onClick={() => handleNav('cancel')}
            className={`cursor-pointer whitespace-nowrap shrink-0 transition-colors hover:text-blue-700 hover:underline underline-offset-4 ${
              activeView === 'cancel' ? 'font-semibold text-blue-700 underline' : ''
            }`}
          >
            Cancelar Reserva
          </button>
          <button
            type="button"
            onClick={() => handleNav('admin')}
            className={`cursor-pointer whitespace-nowrap shrink-0 transition-colors hover:text-blue-700 hover:underline underline-offset-4 ${
              activeView === 'admin' ? 'font-semibold text-blue-700 underline' : ''
            }`}
          >
            Painel Admin
          </button>
        </nav>

        {/* Zona 3: Ação principal + botão de menu mobile */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => handleNav('home', 'agendamento')}
            className="hidden sm:inline-flex cursor-pointer items-center justify-center rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            Agendar Higienização
          </button>

          <button
            type="button"
            aria-label={mobileOpen ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 text-slate-700 transition-colors hover:bg-slate-50 lg:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Menu Mobile */}
      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-4 lg:hidden">
          <div className="flex flex-col gap-1">
            <button
              type="button"
              onClick={() => handleNav('home', 'servicos')}
              className="flex h-11 items-center rounded-lg px-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Serviços
            </button>
            <button
              type="button"
              onClick={() => handleNav('home', 'sobre')}
              className="flex h-11 items-center rounded-lg px-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Sobre a Empresa
            </button>
            <button
              type="button"
              onClick={() => handleNav('home', 'faq')}
              className="flex h-11 items-center rounded-lg px-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Perguntas Frequentes
            </button>
            <button
              type="button"
              onClick={() => handleNav('home', 'contato')}
              className="flex h-11 items-center rounded-lg px-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Contato
            </button>
            <button
              type="button"
              onClick={() => handleNav('cancel')}
              className={`flex h-11 items-center rounded-lg px-3 text-left text-sm font-medium ${
                activeView === 'cancel'
                  ? 'bg-blue-50 text-blue-700 font-semibold'
                  : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              Cancelar Agendamento
            </button>
            <button
              type="button"
              onClick={() => handleNav('admin')}
              className={`flex h-11 items-center rounded-lg px-3 text-left text-sm font-medium ${
                activeView === 'admin'
                  ? 'bg-blue-50 text-blue-700 font-semibold'
                  : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              Painel Administrativo
            </button>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => handleNav('home', 'agendamento')}
                className="flex h-11 w-full items-center justify-center rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800"
              >
                Agendar Higienização
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
