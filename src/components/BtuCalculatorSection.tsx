import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Calculator,
  MessageCircle,
  Minus,
  Plus,
  RotateCcw,
  Sun,
  Sunset,
} from 'lucide-react';
import { buildWhatsAppUrl } from '../lib/constants';

type SizeInputMode = 'area' | 'dimensions';
type SunExposure = 'morning' | 'afternoon';

const COMMERCIAL_BTU_TIERS = [
  {
    btu: 9000,
    label: '9.000 BTUs',
    profile: 'Quartos pequenos, closets ou home office compacto.',
  },
  {
    btu: 12000,
    label: '12.000 BTUs',
    profile: 'Quartos médios, escritórios e salas integradas pequenas.',
  },
  {
    btu: 18000,
    label: '18.000 BTUs',
    profile: 'Salas de estar amplas, suítes grandes ou salas comerciais.',
  },
  {
    btu: 24000,
    label: '24.000 BTUs',
    profile: 'Salas de jantar/estar amplas, lojas e ambientes integrados.',
  },
  {
    btu: 30000,
    label: '30.000 BTUs',
    profile: 'Salões, áreas gourmet cobertas ou escritórios maiores.',
  },
  {
    btu: 36000,
    label: '36.000 BTUs',
    profile: 'Ambientes comerciais amplos e áreas com alta circulação.',
  },
  {
    btu: 48000,
    label: '48.000 BTUs',
    profile: 'Salões comerciais grandes, clínicas ou espaços corporativos.',
  },
  {
    btu: 60000,
    label: '60.000 BTUs',
    profile: 'Grandes ambientes comerciais ou projetos de alta carga térmica.',
  },
] as const;

const QUICK_AREAS = [9, 12, 16, 20, 25, 35];

function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

export function BtuCalculatorSection() {
  const [sizeMode, setSizeMode] = useState<SizeInputMode>('area');
  const [areaM2, setAreaM2] = useState<number>(16);
  const [widthM, setWidthM] = useState<number>(4);
  const [lengthM, setLengthM] = useState<number>(4);
  const [sunExposure, setSunExposure] = useState<SunExposure>('morning');
  const [peopleCount, setPeopleCount] = useState<number>(2);
  const [electronicsCount, setElectronicsCount] = useState<number>(1);

  const effectiveArea = useMemo(() => {
    if (sizeMode === 'area') {
      return clampNumber(areaM2, 4, 150);
    }
    const w = clampNumber(widthM, 1, 30);
    const l = clampNumber(lengthM, 1, 30);
    return Math.round(w * l * 10) / 10;
  }, [sizeMode, areaM2, widthM, lengthM]);

  const calculation = useMemo(() => {
    const btuPerSqm = sunExposure === 'afternoon' ? 800 : 600;
    const extraPeople = Math.max(0, peopleCount - 1);
    const baseBtus = Math.round(effectiveArea * btuPerSqm);
    const peopleBtus = extraPeople * 600;
    const electronicsBtus = electronicsCount * 600;
    const totalEstimated = baseBtus + peopleBtus + electronicsBtus;

    const matchedTier =
      COMMERCIAL_BTU_TIERS.find((tier) => tier.btu >= totalEstimated) ?? null;

    const multiUnitCount = matchedTier
      ? 1
      : Math.max(2, Math.ceil(totalEstimated / 60000));

    return {
      btuPerSqm,
      extraPeople,
      baseBtus,
      peopleBtus,
      electronicsBtus,
      totalEstimated,
      matchedTier,
      multiUnitCount,
    };
  }, [effectiveArea, sunExposure, peopleCount, electronicsCount]);

  const handleReset = () => {
    setSizeMode('area');
    setAreaM2(16);
    setWidthM(4);
    setLengthM(4);
    setSunExposure('morning');
    setPeopleCount(2);
    setElectronicsCount(1);
  };

  const formatIntBR = (n: number) => n.toLocaleString('pt-BR');

  const whatsAppQuoteUrl = useMemo(() => {
    const sunText =
      sunExposure === 'afternoon' ? 'sol forte à tarde' : 'pouco sol / manhã';
    const recommendationLabel = calculation.matchedTier
      ? calculation.matchedTier.label
      : `${calculation.multiUnitCount} aparelhos ou projeto sob medida (${formatIntBR(calculation.totalEstimated)} BTUs)`;

    const msg = [
      'Olá, HD AR-CONDICIONADOS! Usei a calculadora de BTUs no site e gostaria de um orçamento de aparelho.',
      '',
      `• Capacidade sugerida: ${recommendationLabel}`,
      `• Tamanho do ambiente: ${effectiveArea.toLocaleString('pt-BR')} m²`,
      `• Incidência solar: ${sunText}`,
      `• Pessoas no local: ${peopleCount}`,
      `• Eletrônicos (TV/PC): ${electronicsCount}`,
    ].join('\n');

    return buildWhatsAppUrl(msg);
  }, [calculation, effectiveArea, sunExposure, peopleCount, electronicsCount]);

  return (
    <section
      id="calculadora-btu"
      className="border-t border-slate-200/80 bg-white py-16 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wide text-blue-700">
              Auxílio para Compra
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-950 text-balance sm:text-4xl">
              Calculadora de BTUs por tamanho do ambiente
            </h2>
            <p className="mt-3 text-base leading-relaxed text-slate-600">
              Descubra em segundos a potência ideal para o seu espaço antes de comprar.
              Ajuste a metragem, a incidência solar e a quantidade de pessoas e
              eletrônicos.
            </p>
          </div>

          <button
            type="button"
            onClick={handleReset}
            className="inline-flex h-10 self-start cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 whitespace-nowrap transition-colors hover:bg-slate-50 md:self-auto"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Restaurar padrão</span>
          </button>
        </div>

        <div className="mt-10 grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
          {/* Coluna Esquerda: Controles Interativos */}
          <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/70 p-6 sm:p-8 lg:col-span-7">
            <div className="space-y-7">
              {/* 1. Tamanho do ambiente */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label
                    htmlFor={sizeMode === 'area' ? 'btu-area-input' : 'btu-width-input'}
                    className="flex items-center gap-2 text-sm font-semibold text-slate-950"
                  >
                    <Calculator className="h-4 w-4 text-blue-700" />
                    <span>1. Tamanho do ambiente</span>
                  </label>

                  <div
                    role="group"
                    aria-label="Modo de medida do ambiente"
                    className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1"
                  >
                    <button
                      type="button"
                      onClick={() => setSizeMode('area')}
                      className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                        sizeMode === 'area'
                          ? 'bg-blue-700 text-white'
                          : 'text-slate-600 hover:text-slate-950'
                      }`}
                    >
                      Área em m²
                    </button>
                    <button
                      type="button"
                      onClick={() => setSizeMode('dimensions')}
                      className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                        sizeMode === 'dimensions'
                          ? 'bg-blue-700 text-white'
                          : 'text-slate-600 hover:text-slate-950'
                      }`}
                    >
                      Largura × Comprimento
                    </button>
                  </div>
                </div>

                {sizeMode === 'area' ? (
                  <div className="mt-4 space-y-3">
                    <div className="flex items-center justify-between gap-4">
                      <input
                        id="btu-area-slider"
                        type="range"
                        min={6}
                        max={90}
                        step={1}
                        value={Math.min(90, Math.max(6, areaM2))}
                        onChange={(e) => setAreaM2(Number(e.target.value))}
                        aria-label="Selecionar área em metros quadrados"
                        className="h-2 w-full cursor-pointer accent-blue-700"
                      />
                      <div className="flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5">
                        <input
                          id="btu-area-input"
                          type="number"
                          min={4}
                          max={150}
                          value={areaM2}
                          onChange={(e) =>
                            setAreaM2(clampNumber(Number(e.target.value), 4, 150))
                          }
                          className="w-14 bg-transparent text-right font-mono text-base font-bold text-slate-950 tabular-nums focus:outline-none"
                        />
                        <span className="font-mono text-xs font-semibold text-slate-500">
                          m²
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {QUICK_AREAS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setAreaM2(preset)}
                          className={`h-9 cursor-pointer rounded-lg border px-3 font-mono text-xs font-semibold tabular-nums transition-colors ${
                            areaM2 === preset
                              ? 'border-blue-700 bg-blue-700 text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-blue-600 hover:bg-blue-50'
                          }`}
                        >
                          {preset} m²
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3 sm:items-end">
                    <div>
                      <label
                        htmlFor="btu-width-input"
                        className="block text-xs font-medium text-slate-600"
                      >
                        Largura (metros)
                      </label>
                      <input
                        id="btu-width-input"
                        type="number"
                        min={1}
                        max={30}
                        step={0.5}
                        value={widthM}
                        onChange={(e) =>
                          setWidthM(clampNumber(Number(e.target.value), 1, 30))
                        }
                        className="mt-1.5 h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 font-mono text-sm font-semibold text-slate-950 tabular-nums focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="btu-length-input"
                        className="block text-xs font-medium text-slate-600"
                      >
                        Comprimento (metros)
                      </label>
                      <input
                        id="btu-length-input"
                        type="number"
                        min={1}
                        max={30}
                        step={0.5}
                        value={lengthM}
                        onChange={(e) =>
                          setLengthM(clampNumber(Number(e.target.value), 1, 30))
                        }
                        className="mt-1.5 h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 font-mono text-sm font-semibold text-slate-950 tabular-nums focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div className="flex h-11 items-center justify-between rounded-xl border border-slate-200 bg-white px-4">
                      <span className="text-xs font-medium text-slate-500">
                        Área total
                      </span>
                      <span className="font-mono text-sm font-bold text-blue-700 tabular-nums">
                        {effectiveArea.toLocaleString('pt-BR')} m²
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* 2. Incidência solar */}
              <div className="border-t border-slate-200 pt-6">
                <span className="block text-sm font-semibold text-slate-950">
                  2. Incidência de sol no ambiente
                </span>
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setSunExposure('morning')}
                    className={`flex min-h-[56px] cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
                      sunExposure === 'morning'
                        ? 'border-blue-700 bg-blue-50/90 text-slate-950'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <Sun
                      className={`h-5 w-5 shrink-0 ${
                        sunExposure === 'morning' ? 'text-blue-700' : 'text-slate-400'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">Sol da manhã ou sombra</p>
                      <p className="font-mono text-xs text-slate-500 tabular-nums">
                        600 BTUs por m²
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSunExposure('afternoon')}
                    className={`flex min-h-[56px] cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
                      sunExposure === 'afternoon'
                        ? 'border-blue-700 bg-blue-50/90 text-slate-950'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <Sunset
                      className={`h-5 w-5 shrink-0 ${
                        sunExposure === 'afternoon' ? 'text-blue-700' : 'text-slate-400'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">Sol forte à tarde</p>
                      <p className="font-mono text-xs text-slate-500 tabular-nums">
                        800 BTUs por m²
                      </p>
                    </div>
                  </button>
                </div>
              </div>

              {/* 3. Pessoas e eletrônicos */}
              <div className="grid grid-cols-1 gap-4 border-t border-slate-200 pt-6 sm:grid-cols-2">
                <div>
                  <span className="block text-sm font-semibold text-slate-950">
                    3. Pessoas no local
                  </span>
                  <p className="mt-0.5 text-xs text-slate-500">
                    +600 BTUs a partir da 2ª pessoa
                  </p>
                  <div className="mt-2.5 flex items-center justify-between rounded-xl border border-slate-200 bg-white p-1.5">
                    <button
                      type="button"
                      aria-label="Diminuir pessoas"
                      disabled={peopleCount <= 1}
                      onClick={() => setPeopleCount((p) => Math.max(1, p - 1))}
                      className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="font-mono text-sm font-bold text-slate-950 tabular-nums">
                      {peopleCount} {peopleCount === 1 ? 'pessoa' : 'pessoas'}
                    </span>
                    <button
                      type="button"
                      aria-label="Aumentar pessoas"
                      disabled={peopleCount >= 25}
                      onClick={() => setPeopleCount((p) => Math.min(25, p + 1))}
                      className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div>
                  <span className="block text-sm font-semibold text-slate-950">
                    4. Eletrônicos (TV, PC)
                  </span>
                  <p className="mt-0.5 text-xs text-slate-500">
                    +600 BTUs por equipamento ligado
                  </p>
                  <div className="mt-2.5 flex items-center justify-between rounded-xl border border-slate-200 bg-white p-1.5">
                    <button
                      type="button"
                      aria-label="Diminuir eletrônicos"
                      disabled={electronicsCount <= 0}
                      onClick={() => setElectronicsCount((n) => Math.max(0, n - 1))}
                      className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="font-mono text-sm font-bold text-slate-950 tabular-nums">
                      {electronicsCount}{' '}
                      {electronicsCount === 1 ? 'aparelho' : 'aparelhos'}
                    </span>
                    <button
                      type="button"
                      aria-label="Aumentar eletrônicos"
                      disabled={electronicsCount >= 15}
                      onClick={() => setElectronicsCount((n) => Math.min(15, n + 1))}
                      className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Coluna Direita: Resultado e Conversão */}
          <div className="flex flex-col justify-between rounded-2xl bg-[#0A1628] p-6 text-white sm:p-8 lg:col-span-5">
            <div>
              <p className="text-xs font-semibold tracking-wide text-blue-400">
                Capacidade recomendada
              </p>

              <div className="mt-3">
                <p className="font-display font-mono text-4xl font-bold tracking-tight text-white tabular-nums sm:text-5xl">
                  {calculation.matchedTier
                    ? calculation.matchedTier.label
                    : `${calculation.multiUnitCount} aparelhos`}
                </p>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">
                  {calculation.matchedTier
                    ? calculation.matchedTier.profile
                    : 'Para áreas muito amplas, recomendamos dividir em mais de um aparelho para distribuição uniforme do ar.'}
                </p>
              </div>

              <dl className="mt-7 divide-y divide-white/10 border-y border-white/10 text-sm">
                <div className="flex items-center justify-between gap-4 py-3">
                  <dt className="text-slate-300">
                    Área ({effectiveArea.toLocaleString('pt-BR')} m² ×{' '}
                    {calculation.btuPerSqm})
                  </dt>
                  <dd className="font-mono font-semibold text-white tabular-nums">
                    {formatIntBR(calculation.baseBtus)} BTUs
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 py-3">
                  <dt className="text-slate-300">
                    Pessoas adicionais ({calculation.extraPeople})
                  </dt>
                  <dd className="font-mono font-semibold text-white tabular-nums">
                    +{formatIntBR(calculation.peopleBtus)} BTUs
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 py-3">
                  <dt className="text-slate-300">
                    Eletrônicos ({electronicsCount})
                  </dt>
                  <dd className="font-mono font-semibold text-white tabular-nums">
                    +{formatIntBR(calculation.electronicsBtus)} BTUs
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 py-3">
                  <dt className="font-semibold text-blue-300">Carga térmica estimada</dt>
                  <dd className="font-mono font-bold text-blue-300 tabular-nums">
                    {formatIntBR(calculation.totalEstimated)} BTUs
                  </dd>
                </div>
              </dl>
            </div>

            <div className="mt-7 space-y-3">
              <a
                href={whatsAppQuoteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400"
              >
                <MessageCircle className="h-4 w-4 shrink-0" />
                <span>
                  {calculation.matchedTier
                    ? `Orçar ${calculation.matchedTier.label} no WhatsApp`
                    : 'Solicitar projeto no WhatsApp'}
                </span>
                <ArrowUpRight className="h-4 w-4 shrink-0" />
              </a>
              <p className="text-xs leading-relaxed text-slate-400">
                Cálculo orientativo. Nossa equipe confirma a melhor potência e modelo
                para o seu ambiente durante o atendimento.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
