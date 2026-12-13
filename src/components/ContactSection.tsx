import { ArrowUpRight, Instagram, MessageCircle, Phone } from 'lucide-react';
import {
  buildWhatsAppUrl,
  INSTAGRAM_HANDLE,
  INSTAGRAM_URL,
  WHATSAPP_BASE_URL,
  WHATSAPP_DISPLAY,
  WHATSAPP_SECONDARY_DISPLAY,
  WHATSAPP_SECONDARY_URL,
} from '../lib/constants';

export function ContactSection() {
  const quickActions = [
    {
      label: 'Solicitar orçamento',
      message: 'Olá! Gostaria de solicitar um orçamento com a HD AR-CONDICIONADOS.',
    },
    {
      label: 'Falar com atendente',
      message: 'Olá! Gostaria de falar com um atendente da HD AR-CONDICIONADOS.',
    },
    {
      label: 'Tirar dúvidas',
      message: 'Olá! Tenho algumas dúvidas sobre os serviços da HD AR-CONDICIONADOS.',
    },
    {
      label: 'Consultar serviços',
      message:
        'Olá! Gostaria de consultar os serviços de instalação, higienização, manutenção ou venda.',
    },
  ];

  return (
    <section
      id="contato"
      className="border-t border-slate-800 bg-[#0A1628] py-16 text-white sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-6">
            <p className="text-xs font-semibold tracking-wide text-blue-400">
              Redes Sociais e Contato
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-white text-balance sm:text-4xl">
              Atendimento direto pelos nossos canais oficiais
            </h2>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-300">
              Precisa de orçamento, instalação, manutenção ou quer tirar alguma dúvida?
              Chame nossa equipe no WhatsApp oficial ou acompanhe nosso perfil no
              Instagram.
            </p>

            <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <a
                href={WHATSAPP_BASE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-start gap-3.5 rounded-xl border border-white/10 bg-white/5 p-4 transition-colors hover:border-blue-400/50 hover:bg-white/10"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
                  <Phone className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-400">WhatsApp Oficial</p>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-white tabular-nums">
                    {WHATSAPP_DISPLAY}
                  </p>
                </div>
              </a>

              <a
                href={WHATSAPP_SECONDARY_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-start gap-3.5 rounded-xl border border-white/10 bg-white/5 p-4 transition-colors hover:border-blue-400/50 hover:bg-white/10"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
                  <Phone className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-400">WhatsApp 2</p>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-white tabular-nums">
                    {WHATSAPP_SECONDARY_DISPLAY}
                  </p>
                </div>
              </a>

              <a
                href={INSTAGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-start gap-3.5 rounded-xl border border-white/10 bg-white/5 p-4 transition-colors hover:border-blue-400/50 hover:bg-white/10 sm:col-span-2"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
                  <Instagram className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-400">Instagram</p>
                  <p className="mt-0.5 truncate text-sm font-semibold text-white">
                    {INSTAGRAM_HANDLE}
                  </p>
                </div>
              </a>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-6 sm:p-8">
              <h3 className="font-display text-lg font-semibold text-white">
                Escolha como deseja iniciar o atendimento
              </h3>
              <p className="mt-1 text-sm text-slate-400">
                Os botões abaixo alternam automaticamente entre os dois números oficiais{' '}
                <span className="font-mono text-slate-200">{WHATSAPP_DISPLAY}</span> e{' '}
                <span className="font-mono text-slate-200">{WHATSAPP_SECONDARY_DISPLAY}</span>.
              </p>

              <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {quickActions.map((action) => (
                  <a
                    key={action.label}
                    href={buildWhatsAppUrl(action.message)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[48px] items-center justify-between gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-sm font-semibold text-white transition-colors hover:border-blue-400 hover:bg-blue-600"
                  >
                    <span className="flex items-center gap-2.5">
                      <MessageCircle className="h-4 w-4 shrink-0 text-blue-400" />
                      <span>{action.label}</span>
                    </span>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-400" />
                  </a>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
