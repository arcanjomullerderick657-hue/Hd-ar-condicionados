import { CalendarCheck, MessageCircle, ShieldCheck, Wind } from 'lucide-react';
import { motion } from 'motion/react';
import { buildWhatsAppUrl, COMPANY_NAME, IMAGES } from '../lib/constants';
import { ResilientImage } from './ResilientImage';

interface HeroSectionProps {
  onScheduleClick: () => void;
  onCancelClick: () => void;
}

export function HeroSection({ onScheduleClick, onCancelClick }: HeroSectionProps) {
  const whatsappHeroUrl = buildWhatsAppUrl(
    'Olá! Gostaria de falar com um atendente da HD AR-CONDICIONADOS.'
  );

  return (
    <section
      id="inicio"
      className="relative overflow-hidden border-b border-slate-200/80 bg-gradient-to-b from-slate-50 via-white to-white"
    >
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
        <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Coluna Esquerda: Mensagem principal e CTAs */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col justify-center lg:col-span-6"
          >
            <div className="mb-4 flex items-center gap-2 text-xs font-medium text-blue-700">
              <span>Climatização Residencial e Comercial</span>
              <span aria-hidden="true">·</span>
              <span>Segunda a Sexta, 08h às 17h</span>
            </div>

            <h1 className="font-display text-4xl font-bold tracking-tight text-slate-950 text-balance sm:text-5xl lg:text-[3.5rem] lg:leading-[1.08]">
              {COMPANY_NAME}
            </h1>

            <p className="mt-5 text-xl font-medium leading-snug text-blue-900 text-balance sm:text-2xl">
              “Seu ar-condicionado limpo, funcionando bem e pronto para o seu conforto.”
            </p>

            <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600">
              Atuamos com compromisso, qualidade técnica e atenção em cada atendimento.
              Do cuidado preventivo na higienização à instalação, manutenção e venda de
              equipamentos, oferecemos atendimento profissional para garantir ar puro e
              desempenho confiável no seu ambiente.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <button
                type="button"
                onClick={onScheduleClick}
                className="inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-2.5 rounded-xl bg-blue-700 px-6 py-3 text-sm font-semibold text-white whitespace-nowrap shadow-sm transition-colors hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              >
                <CalendarCheck className="h-4 w-4 shrink-0" />
                <span>AGENDAR HIGIENIZAÇÃO</span>
              </button>

              <a
                href={whatsappHeroUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[48px] items-center justify-center gap-2.5 rounded-xl border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-900 whitespace-nowrap transition-colors hover:border-blue-600 hover:bg-blue-50/60 hover:text-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              >
                <MessageCircle className="h-4 w-4 shrink-0 text-blue-700" />
                <span>CHAMAR ATENDENTE NO WHATSAPP</span>
              </a>
            </div>

            <div className="mt-4">
              <button
                type="button"
                onClick={onCancelClick}
                className="cursor-pointer text-sm font-medium text-slate-600 underline-offset-4 transition-colors hover:text-blue-700 hover:underline"
              >
                Já tem um agendamento? Consultar ou cancelar reserva →
              </button>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-4 border-t border-slate-200 pt-6 sm:grid-cols-2">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
                  <Wind className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Agendamento Online Direto
                  </p>
                  <p className="text-xs leading-relaxed text-slate-600">
                    Escolha data e horário disponíveis para higienização sem esperar resposta.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Atendimento Organizado
                  </p>
                  <p className="text-xs leading-relaxed text-slate-600">
                    Código único de reserva e suporte direto pelo WhatsApp oficial.
                  </p>
                </div>
              </div>
            </div>
          </motion.div>

          {/* Coluna Direita: Imagem de destaque */}
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6"
          >
            <div className="relative h-full min-h-[280px] overflow-hidden rounded-2xl border border-slate-200 bg-slate-900 shadow-sm sm:min-h-[380px]">
              <ResilientImage
                src={IMAGES.hero}
                alt="Aparelho de ar-condicionado split instalado em ambiente moderno e climatizado"
                fallbackTitle="HD AR-CONDICIONADOS"
                className="h-full w-full object-cover lg:h-full"
              />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/75 via-slate-950/25 to-transparent p-6">
                <p className="text-sm font-medium text-white">
                  Climatização com cuidado técnico, limpeza e pontualidade
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
