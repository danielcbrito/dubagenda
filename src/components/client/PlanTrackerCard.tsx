import { ArrowRight } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";

interface PlanTrackerCardProps {
  planName: string;
  usedAppointments: number;
  totalAppointments?: number | null | undefined;
  nextBillingDate?: string | null | undefined;
  paymentMethod?: string | null | undefined;
  onViewDetails: () => void;
  servicoNome?: string | undefined;
  planDescription?: string | null | undefined;
  diasRestantes?: number | undefined;
  assinaturaId?: string | undefined;
  planoPreco?: number | undefined;
  userId?: string | undefined;
  onRenovado?: (() => void) | undefined;
  cashPending?: boolean | undefined;
}

/**
 * Banner do Plano Contratado 100% alinhado à estrutura, dimensões e sistema visual do LoyaltyCard:
 * anel circular de progresso com coroa ilustrada e contador de cortes abaixo,
 * divisor vertical fino, nome real do plano, descrição objetiva, link "Ver meu plano →"
 * e emblema de cartão DUB à direita.
 */
export function PlanTrackerCard({
  planName,
  usedAppointments,
  totalAppointments,
  nextBillingDate,
  onViewDetails,
  servicoNome,
  cashPending,
}: PlanTrackerCardProps) {
  const prefersReducedMotion = useReducedMotion();

  const numericLimit = typeof totalAppointments === "number" ? totalAppointments : Number(totalAppointments);
  const hasFiniteLimit = Number.isFinite(numericLimit) && numericLimit > 0;

  const used = hasFiniteLimit
    ? Math.max(0, Math.min(usedAppointments, numericLimit))
    : Math.max(0, usedAppointments);
  const remaining = hasFiniteLimit ? Math.max(0, numericLimit - used) : null;
  const progressRatio = hasFiniteLimit
    ? Math.max(0, Math.min(1, used / numericLimit))
    : 1;

  const radius = 20.5;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progressRatio);

  const trimmedPlanName = (planName || "").trim();
  const displayPlanName = trimmedPlanName
    ? /^plano\b/i.test(trimmedPlanName)
      ? trimmedPlanName
      : `Plano ${trimmedPlanName}`
    : "Meu Plano";

  const isLifetimePlan =
    !hasFiniteLimit &&
    (!nextBillingDate || /vit[aá]l[ií]cio/i.test(trimmedPlanName));

  const descriptionText = cashPending
    ? "Pagamento pendente na barbearia."
    : hasFiniteLimit && remaining !== null
      ? remaining === 0
        ? "Todos os cortes do ciclo foram utilizados."
        : remaining === 1
          ? "1 corte disponível no seu plano."
          : `${remaining} cortes disponíveis no seu plano.`
      : servicoNome
        ? `${servicoNome} · ${isLifetimePlan ? "Plano vitalício ativo." : "Cortes ilimitados."}`
        : isLifetimePlan
          ? "Plano vitalício com acesso ativo."
          : "Cortes ilimitados ativos no seu plano.";

  const ariaSummary = hasFiniteLimit && remaining !== null
    ? `${displayPlanName}: ${used} de ${numericLimit} cortes utilizados, ${remaining} disponíveis. Ver meu plano`
    : `${displayPlanName}: ${used} cortes realizados. Ver meu plano`;

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
      style={{
        background: "linear-gradient(125deg, #FFFFFF 48%, #FAF6F6 82%, #F6EFEF 100%)",
      }}
      className="relative rounded-[22px] border border-neutral-200/85 shadow-[0_2px_10px_rgba(0,0,0,0.03)] overflow-hidden"
    >
      {/* Traço suave cinza estratégico atrás da arte à direita (idêntico ao LoyaltyCard) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 120 96"
        className="absolute right-0 bottom-0 w-28 h-24 text-neutral-200/55 pointer-events-none select-none"
        fill="none"
      >
        <path d="M12 96C48 72 82 40 120 12V96H12Z" fill="currentColor" opacity="0.55" />
      </svg>

      <button
        type="button"
        onClick={onViewDetails}
        aria-label={ariaSummary}
        className="relative z-10 w-full text-left px-3.5 py-3 flex items-center gap-3 active:scale-[0.985] transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-inset rounded-[22px]"
      >
        {/* Esquerda: Mesmo círculo do Programa de Fidelidade com coroa DUB + consumo abaixo */}
        <div className="w-[70px] shrink-0 flex flex-col items-center justify-center">
          <div className="relative w-[50px] h-[50px] flex items-center justify-center">
            <svg viewBox="0 0 54 54" className="w-[50px] h-[50px] -rotate-90" aria-hidden="true">
              <circle cx="27" cy="27" r={radius} fill="#F1F2F4" stroke="#E5E7EB" strokeWidth="5" />
              <circle
                cx="27"
                cy="27"
                r={radius}
                fill="none"
                stroke="#B91C1C"
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
              />
            </svg>
            {/* Coroa ilustrada centralizada representando o plano DUB */}
            <svg
              viewBox="0 0 28 24"
              className="w-[21px] h-[18px] text-[#111113] absolute"
              fill="none"
              aria-hidden="true"
            >
              <circle cx="4.5" cy="6.2" r="1.7" fill="currentColor" />
              <circle cx="14" cy="3.2" r="1.9" fill="currentColor" />
              <circle cx="23.5" cy="6.2" r="1.7" fill="currentColor" />
              <path
                d="M5.5 17.5L4.4 8.2L9.8 12.6L14 5.2L18.2 12.6L23.6 8.2L22.5 17.5C16.8 16.3 11.2 16.3 5.5 17.5Z"
                fill="currentColor"
              />
              <path
                d="M6 20.5C11.3 19.3 16.7 19.3 22 20.5"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
          </div>

          <span className="text-[11px] font-bold text-[#111113] leading-[1.15] text-center mt-1 tabular-nums">
            {hasFiniteLimit ? (
              <>
                {used} de {numericLimit}
                <br />
                <span className="font-semibold text-neutral-600">
                  {numericLimit === 1 ? "corte" : "cortes"}
                </span>
              </>
            ) : (
              <>
                {used} {used === 1 ? "corte" : "cortes"}
                <br />
                <span className="font-semibold text-neutral-600">
                  {isLifetimePlan ? "vitalício" : "ilimitado"}
                </span>
              </>
            )}
          </span>
        </div>

        {/* Divisor vertical limpo (idêntico ao LoyaltyCard) */}
        <div className="w-px self-stretch bg-neutral-200/85 shrink-0 my-1" aria-hidden="true" />

        {/* Centro: Nome real do plano, descrição curta e link "Ver meu plano" */}
        <div className="flex-1 min-w-0 py-0.5">
          <h3 className="text-[14px] sm:text-[14.5px] font-bold text-[#111113] tracking-tight leading-tight font-display truncate">
            {displayPlanName}
          </h3>
          <p className="text-[11.5px] text-neutral-500 leading-[1.3] mt-0.5 line-clamp-2 tabular-nums">
            {descriptionText}
          </p>
          <span className="inline-flex items-center gap-1 text-[12px] font-bold text-[#C81E1E] mt-1.5">
            Ver meu plano
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </span>
        </div>

        {/* Direita: Cartão VIP DUB preto 3D na mesma proporção do ícone do LoyaltyCard */}
        <div className="shrink-0 flex items-center justify-center pr-0.5" aria-hidden="true">
          <svg viewBox="0 0 64 64" className="w-[54px] h-[54px]" fill="none">
            {/* Sombra suave de apoio */}
            <ellipse cx="31" cy="52.5" rx="18" ry="3.2" fill="#000000" opacity="0.14" />
            {/* Risquinhos vermelhos de destaque */}
            <path d="M51 14L56 10M54 21L60 20" stroke="#DC2626" strokeWidth="2.2" strokeLinecap="round" />

            {/* Corpo do cartão preto inclinado */}
            <g transform="rotate(-11 31 32)">
              <rect x="7" y="17" width="48" height="31" rx="6" fill="#18181B" />
              <rect x="7" y="17" width="48" height="31" rx="6" stroke="#FFFFFF" strokeOpacity="0.12" strokeWidth="1" />
              {/* Brilho diagonal sutil */}
              <path d="M12 17H28L15 48H9C7.9 48 7 47.1 7 46V22C7 19.2 9.2 17 12 17Z" fill="#27272A" opacity="0.55" />
              {/* Identificação DUB em branco + pincelada vermelha */}
              <text
                x="31"
                y="34"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="12.5"
                fontWeight="900"
                fontStyle="italic"
                fontFamily="Plus Jakarta Sans, Inter, sans-serif"
                letterSpacing="0.8"
              >
                DUB
              </text>
              <path d="M19 39.5C26.5 38 35.5 37.8 43 38.8" stroke="#DC2626" strokeWidth="2.2" strokeLinecap="round" />
            </g>
          </svg>
        </div>
      </button>
    </motion.div>
  );
}
