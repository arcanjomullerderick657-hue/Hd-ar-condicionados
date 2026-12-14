import { Instagram, MessageCircle } from 'lucide-react';
import {
  COMPANY_LOGO,
  COMPANY_NAME,
  INSTAGRAM_HANDLE,
  INSTAGRAM_URL,
  WHATSAPP_BASE_URL,
  WHATSAPP_DISPLAY,
  WHATSAPP_SECONDARY_DISPLAY,
  WHATSAPP_SECONDARY_URL,
} from '../lib/constants';
import type { AppView } from './Navbar';

interface FooterProps {
  onNavigate: (view: AppView, sectionId?: string) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  return (
    <footer className="border-t border-slate-800 bg-slate-950 py-12 text-slate-300">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
          <div className="md:col-span-5">
            <div className="flex items-center gap-3.5">
              <img
                src={COMPANY_LOGO}
                alt="Logo HD AR-CONDICIONADOS"
                referrerPolicy="no-referrer"
                className="h-14 w-14 rounded-xl border border-white/15 object-cover shrink-0"
              />
              <div>
                <p className="font-display text-lg font-bold tracking-tight text-white">
                  {COMPANY_NAME}
                </p>
                <p className="mt-1 text-sm text-slate-400">
                  Instalação • Higienização • Manutenção • Venda
                </p>
              </div>
            </div>
            <div className="mt-5 space-y-2 text-sm">
              <a
                href={WHATSAPP_BASE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 text-slate-300 transition-colors hover:text-white"
              >
                <MessageCircle className="h-4 w-4 text-blue-400" />
                <span>WhatsApp: {WHATSAPP_DISPLAY}</span>
              </a>
              <a
                href={WHATSAPP_SECONDARY_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 text-slate-300 transition-colors hover:text-white"
              >
                <MessageCircle className="h-4 w-4 text-blue-400" />
                <span>WhatsApp: {WHATSAPP_SECONDARY_DISPLAY}</span>
              </a>
              <a
                href={INSTAGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 text-slate-300 transition-colors hover:text-white"
              >
                <Instagram className="h-4 w-4 text-blue-400" />
                <span>Instagram: {INSTAGRAM_HANDLE}</span>
              </a>
            </div>
          </div>

          <div className="md:col-span-4">
            <p className="text-xs font-semibold tracking-wide text-slate-400">
              Navegação
            </p>
            <ul className="mt-3 grid grid-cols-2 gap-y-2.5 gap-x-4 text-sm">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('home', 'servicos')}
                  className="cursor-pointer text-slate-300 transition-colors hover:text-white"
                >
                  Serviços
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('home', 'agendamento')}
                  className="cursor-pointer text-slate-300 transition-colors hover:text-white"
                >
                  Agendamento
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('home', 'calculadora-btu')}
                  className="cursor-pointer text-slate-300 transition-colors hover:text-white"
                >
                  Calculadora de BTU
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('home', 'faq')}
                  className="cursor-pointer text-slate-300 transition-colors hover:text-white"
                >
                  Perguntas Frequentes
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('home', 'contato')}
                  className="cursor-pointer text-slate-300 transition-colors hover:text-white"
                >
                  Contato
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('cancel')}
                  className="cursor-pointer text-slate-300 transition-colors hover:text-white"
                >
                  Cancelar Reserva
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('admin')}
                  className="cursor-pointer text-slate-300 transition-colors hover:text-white"
                >
                  Painel Administrativo
                </button>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3">
            <p className="text-xs font-semibold tracking-wide text-slate-400">
              Horário de Atendimento
            </p>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              Segunda a Sexta-feira
              <br />
              08h às 17h
            </p>
            <p className="mt-2 text-xs text-slate-500">
              Agendamentos de higienização disponíveis somente em dias úteis.
            </p>
          </div>
        </div>

        <div className="mt-10 border-t border-slate-800/80 pt-6 text-xs text-slate-500 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} {COMPANY_NAME}. Todos os direitos reservados.</p>
          <p>Atendimento online e WhatsApp oficial</p>
        </div>
      </div>
    </footer>
  );
}
