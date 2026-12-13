import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { WHATSAPP_DISPLAY, WHATSAPP_SECONDARY_DISPLAY } from '../lib/constants';

interface FaqSectionProps {
  onGoToBooking: () => void;
  onGoToCancel: () => void;
}

export function FaqSection({ onGoToBooking, onGoToCancel }: FaqSectionProps) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const faqs = [
    {
      question: 'Quais serviços a HD oferece?',
      answer:
        'A HD AR-CONDICIONADOS oferece quatro frentes principais de atendimento: Instalação de aparelhos de ar-condicionado, Higienização completa dos equipamentos, Manutenção para conservação do funcionamento e Venda de aparelhos de ar-condicionado.',
    },
    {
      question: 'Como funciona o agendamento?',
      answer:
        'O agendamento online é exclusivo para o serviço de higienização. Você escolhe uma data disponível de segunda a sexta-feira, seleciona um horário livre entre 08h e 17h, preenche seus dados e recebe na hora um código único de reserva para acompanhamento e envio pelo WhatsApp.',
    },
    {
      question: 'Como funciona a higienização?',
      answer:
        'A higienização consiste na limpeza cuidadosa do equipamento para remover poeira, resíduos e impurezas acumuladas, contribuindo diretamente para a qualidade do ar no ambiente e para o bom funcionamento do aparelho.',
    },
    {
      question: 'Como posso cancelar um agendamento?',
      answer:
        'Acesse a página de Cancelamento pelo topo da tela, pelo link direto salvo no seu WhatsApp/Google Agenda ou na seção de agendamento. Reservas feitas no mesmo aparelho aparecem automaticamente com botão de cancelamento rápido, ou você pode localizar pelo código (HD-XXXXXX) ou pelo seu telefone e data do atendimento.',
    },
    {
      question: 'Como entrar em contato?',
      answer: `Você pode falar diretamente com nossa equipe pelo WhatsApp oficial ${WHATSAPP_DISPLAY} ou pelo número ${WHATSAPP_SECONDARY_DISPLAY}, além de acompanhar nossas novidades pelo Instagram @hd.ar-condicionado.`,
    },
    {
      question: 'Como solicitar instalação ou manutenção?',
      answer: `Os atendimentos de instalação, manutenção e consulta para compra de aparelhos são realizados diretamente pelos nossos números oficiais de WhatsApp (${WHATSAPP_DISPLAY} e ${WHATSAPP_SECONDARY_DISPLAY}), onde nossa equipe entende sua necessidade e orienta os próximos passos.`,
    },
  ];

  return (
    <section id="faq" className="bg-white py-16 sm:py-20">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <div className="text-center">
          <p className="text-xs font-semibold tracking-wide text-blue-700">
            Dúvidas Comuns
          </p>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-950 text-balance sm:text-4xl">
            Perguntas Frequentes
          </h2>
          <p className="mt-3 text-base text-slate-600">
            Tire suas dúvidas sobre atendimentos, agendamentos e canais de contato.
          </p>
        </div>

        <div className="mt-10 divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
          {faqs.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div key={item.question} className="px-5 sm:px-7">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  className="flex min-h-[60px] w-full cursor-pointer items-center justify-between gap-4 py-4 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                >
                  <span className="font-display text-base font-semibold text-slate-950 sm:text-lg">
                    {item.question}
                  </span>
                  <ChevronDown
                    className={`h-5 w-5 shrink-0 text-slate-500 transition-transform duration-200 ${
                      isOpen ? 'rotate-180 text-blue-700' : ''
                    }`}
                  />
                </button>

                {isOpen && (
                  <div className="pb-5 text-sm leading-relaxed text-slate-600 sm:text-base">
                    <p>{item.answer}</p>
                    {idx === 1 && (
                      <button
                        type="button"
                        onClick={onGoToBooking}
                        className="mt-3 cursor-pointer text-sm font-semibold text-blue-700 hover:underline"
                      >
                        Ir para o agendamento de higienização →
                      </button>
                    )}
                    {idx === 3 && (
                      <button
                        type="button"
                        onClick={onGoToCancel}
                        className="mt-3 cursor-pointer text-sm font-semibold text-blue-700 hover:underline"
                      >
                        Acessar página de cancelamento →
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
