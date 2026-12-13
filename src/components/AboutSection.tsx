import { CheckCircle2, MessageCircle } from 'lucide-react';
import { buildWhatsAppUrl, COMPANY_NAME, IMAGES } from '../lib/constants';
import { ResilientImage } from './ResilientImage';

export function AboutSection() {
  const pillars = [
    {
      title: 'Compromisso com cada cliente',
      text: 'Atendimento claro desde o primeiro contato, com horários organizados e comunicação direta pelo WhatsApp.',
    },
    {
      title: 'Cuidado técnico e limpeza',
      text: 'Cada serviço é conduzido com atenção ao ambiente do cliente, organização dos materiais e foco no funcionamento adequado do equipamento.',
    },
    {
      title: 'Soluções completas em climatização',
      text: 'Unimos higienização com agendamento online, instalação segura, manutenção cuidadosa e comercialização de aparelhos.',
    },
  ];

  return (
    <section
      id="sobre"
      className="border-y border-slate-200/80 bg-slate-50 py-16 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-5">
            <div className="h-full min-h-[280px] overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <ResilientImage
                src={IMAGES.equipe}
                alt="Equipe da HD AR-CONDICIONADOS uniformizada e pronta para atender"
                fallbackTitle={COMPANY_NAME}
                className="h-full w-full object-cover object-top lg:h-full"
              />
            </div>
          </div>

          <div className="flex flex-col justify-center lg:col-span-7">
            <p className="text-xs font-semibold tracking-wide text-blue-700">
              Sobre a Empresa
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-950 text-balance sm:text-4xl">
              Dedicação e seriedade no cuidado com a sua climatização
            </h2>
            <p className="mt-4 text-base leading-relaxed text-slate-600">
              A <strong className="font-semibold text-slate-900">{COMPANY_NAME}</strong>{' '}
              trabalha com foco em entregar serviços confiáveis, transparentes e bem
              executados. Acreditamos que um atendimento de qualidade começa pelo
              respeito ao seu tempo, ao seu espaço e ao bom funcionamento do seu
              equipamento.
            </p>

            <div className="mt-8 space-y-5">
              {pillars.map((item) => (
                <div key={item.title} className="flex items-start gap-3.5">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-blue-700" />
                  <div>
                    <h3 className="text-base font-semibold text-slate-950">
                      {item.title}
                    </h3>
                    <p className="mt-1 text-sm leading-relaxed text-slate-600">
                      {item.text}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-8">
              <a
                href={buildWhatsAppUrl(
                  'Olá! Gostaria de conhecer mais sobre os serviços da HD AR-CONDICIONADOS.'
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-900 transition-colors hover:border-blue-600 hover:bg-blue-50 hover:text-blue-800"
              >
                <MessageCircle className="h-4 w-4 text-blue-700" />
                <span>Falar com a equipe no WhatsApp</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
