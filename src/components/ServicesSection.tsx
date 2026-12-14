import { ArrowUpRight, CalendarCheck, MessageCircle } from 'lucide-react';
import { buildWhatsAppUrl, IMAGES } from '../lib/constants';
import { ResilientImage } from './ResilientImage';

interface ServicesSectionProps {
  onBookHigienizacao: () => void;
  onOpenBtuCalculator?: () => void;
}

export function ServicesSection({
  onBookHigienizacao,
  onOpenBtuCalculator,
}: ServicesSectionProps) {
  const services = [
    {
      index: '01.',
      title: 'INSTALAÇÃO',
      description:
        'Instalação de aparelhos de ar-condicionado com qualidade e segurança.',
      image: IMAGES.instalacao,
      alt: 'Técnico realizando instalação de ar-condicionado split com ferramentas de precisão',
      mode: 'whatsapp' as const,
      buttonLabel: 'Solicitar Instalação no WhatsApp',
      whatsappMessage:
        'Olá! Gostaria de solicitar informações e orçamento para instalação de ar-condicionado.',
    },
    {
      index: '02.',
      title: 'HIGIENIZAÇÃO',
      description:
        'Limpeza e higienização dos equipamentos, contribuindo para a qualidade do ar e o bom funcionamento.',
      image: IMAGES.higienizacao,
      alt: 'Técnico executando higienização completa de ar-condicionado com bolsa coletora',
      mode: 'booking' as const,
      buttonLabel: 'Agendar Higienização Online',
      whatsappMessage: '',
    },
    {
      index: '03.',
      title: 'MANUTENÇÃO',
      description:
        'Serviços de manutenção para cuidar dos equipamentos e auxiliar na conservação do funcionamento.',
      image: IMAGES.manutencao,
      alt: 'Técnico da HD AR-CONDICIONADOS com equipamento de segurança realizando manutenção na unidade condensadora externa',
      mode: 'whatsapp' as const,
      buttonLabel: 'Solicitar Manutenção no WhatsApp',
      whatsappMessage:
        'Olá! Preciso de atendimento para manutenção do meu aparelho de ar-condicionado.',
    },
    {
      index: '04.',
      title: 'VENDA',
      description: 'Comercialização de aparelhos de ar-condicionado.',
      image: IMAGES.venda,
      alt: 'Aparelho de ar-condicionado inverter branco com controle remoto',
      mode: 'whatsapp' as const,
      buttonLabel: 'Consultar Aparelhos no WhatsApp',
      whatsappMessage:
        'Olá! Gostaria de consultar os modelos de ar-condicionado disponíveis para venda.',
    },
  ];

  return (
    <section id="servicos" className="bg-white py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold tracking-wide text-blue-700">
            Nossas Soluções
          </p>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-950 text-balance sm:text-4xl">
            Serviços especializados para o seu conforto térmico
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-600">
            Agende sua higienização diretamente pelo site ou fale com nossa equipe no
            WhatsApp oficial para instalação, manutenção e venda de equipamentos.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
          {services.map((service) => (
            <article
              key={service.title}
              className={`flex flex-col overflow-hidden rounded-2xl border bg-white transition-colors ${
                service.mode === 'booking'
                  ? 'border-blue-200 bg-blue-50/20'
                  : 'border-slate-200'
              }`}
            >
              <div className="aspect-[4/3] w-full overflow-hidden border-b border-slate-200/80 bg-slate-100">
                <ResilientImage
                  src={service.image}
                  alt={service.alt}
                  fallbackTitle={service.title}
                  className="h-full w-full object-cover object-top transition-transform duration-300 hover:scale-[1.02]"
                />
              </div>

              <div className="flex flex-1 flex-col justify-between p-6">
                <div>
                  <div className="flex items-center justify-between gap-4 text-xs text-slate-500">
                    <span className="font-mono font-medium text-blue-700">
                      {service.index}
                    </span>
                    <span>
                      {service.mode === 'booking'
                        ? 'Agendamento online disponível'
                        : 'Atendimento via WhatsApp'}
                    </span>
                  </div>

                  <h3 className="mt-2 font-display text-xl font-bold tracking-tight text-slate-950">
                    {service.title}
                  </h3>

                  <p className="mt-2 text-sm leading-relaxed text-slate-600 sm:text-base">
                    {service.description}
                  </p>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-200/70">
                  {service.mode === 'booking' ? (
                    <button
                      type="button"
                      onClick={onBookHigienizacao}
                      className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                    >
                      <CalendarCheck className="h-4 w-4 shrink-0" />
                      <span>{service.buttonLabel}</span>
                    </button>
                  ) : (
                    <div className="space-y-3">
                      <a
                        href={buildWhatsAppUrl(service.whatsappMessage)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-900 transition-colors hover:border-blue-600 hover:bg-blue-50 hover:text-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                      >
                        <MessageCircle className="h-4 w-4 shrink-0 text-blue-700" />
                        <span>{service.buttonLabel}</span>
                        <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-400" />
                      </a>
                      {service.title === 'VENDA' && onOpenBtuCalculator && (
                        <button
                          type="button"
                          onClick={onOpenBtuCalculator}
                          className="w-full cursor-pointer text-center text-xs font-semibold text-blue-700 underline-offset-4 hover:underline"
                        >
                          Calcular BTU ideal para o ambiente →
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
