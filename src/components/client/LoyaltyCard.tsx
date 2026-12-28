import { ArrowRight, Star } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";

interface LoyaltyCardProps {
  points: number;
  redemptions: number;
  pontosNecessarios?: number;
  onViewDetails: () => void;
  compact?: boolean;
}

/**
 * Banner do Programa de Fidelidade 100% alinhado à referência visual DUB:
 * anel circular de progresso com fundo suave e estrela preta central,
 * divisor vertical fino, texto enxuto com link vermelho e caixa de presente 3D à direita.
 */
export function LoyaltyCard({
  points,
  redemptions,
  pontosNecessarios = 8,
  onViewDetails,
  compact = false,
}: LoyaltyCardProps) {
  const prefersReducedMotion = useReducedMotion();
  const currentCycleProgress = points === pontosNecessarios ? pontosNecessarios : (points % pontosNecessarios);
  const remaining = Math.max(0, pontosNecessarios - currentCycleProgress);
  const progressRatio = Math.max(0, Math.min(1, currentCycleProgress / pontosNecessarios));

  const radius = 20.5;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progressRatio);

  const rewardText =
    redemptions > 0
      ? `Você tem ${redemptions} corte grátis disponível!`
      : currentCycleProgress > 0
        ? remaining === 1
          ? "Falta 1 ponto para seu corte grátis!"
          : `Faltam ${remaining} pontos para seu corte grátis!`
        : "Acumule pontos e ganhe seu corte grátis!";

  if (compact) {
    return (
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: "easeOut" }}
        className="rounded-[22px] bg-white border border-neutral-200/85 shadow-[0_2px_10px_rgba(0,0,0,0.03)] overflow-hidden"
      >
        <button
          type="button"
          onClick={onViewDetails}
          aria-label={`Programa de Fidelidade: ${currentCycleProgress} de ${pontosNecessarios} pontos. Ver meus pontos`}
          className="w-full text-left px-4 py-3 flex items-center gap-3 active:scale-[0.985] transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-inset"
        >
          <div className="relative w-11 h-11 flex items-center justify-center shrink-0">
            <svg viewBox="0 0 52 52" className="w-11 h-11 -rotate-90" aria-hidden="true">
              <circle cx="26" cy="26" r="20" fill="#F4F4F5" stroke="#E5E7EB" strokeWidth="4.5" />
              <circle
                cx="26"
                cy="26"
                r="20"
                fill="none"
                stroke="#B91C1C"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 20}
                strokeDashoffset={2 * Math.PI * 20 * (1 - progressRatio)}
              />
            </svg>
            <Star className="w-4 h-4 text-[#111113] fill-[#111113] absolute" aria-hidden="true" />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13.5px] font-bold text-[#111113] tracking-tight truncate">
                Programa de Fidelidade
              </p>
              <span className="text-[11.5px] font-bold text-neutral-800 tabular-nums shrink-0">
                {currentCycleProgress} de {pontosNecessarios}
              </span>
            </div>
            <p className="text-[12px] text-[#C81E1E] font-bold inline-flex items-center gap-1 mt-0.5">
              Ver meus pontos
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </p>
          </div>
        </button>
      </motion.div>
    );
  }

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
      {/* Traço suave cinza estratégico atrás da arte à direita */}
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
        aria-label={`Programa de Fidelidade: ${currentCycleProgress} de ${pontosNecessarios} pontos. Ver meus pontos`}
        className="relative z-10 w-full text-left px-3.5 py-3 flex items-center gap-3 active:scale-[0.985] transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-inset rounded-[22px]"
      >
        {/* Esquerda: Anel circular com estrela preta e contagem em 2 linhas */}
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
            <Star className="w-4 h-4 text-[#111113] fill-[#111113] absolute" aria-hidden="true" />
          </div>
          <span className="text-[11px] font-bold text-[#111113] leading-[1.15] text-center mt-1 tabular-nums">
            {currentCycleProgress} de {pontosNecessarios}
            <br />
            <span className="font-semibold text-neutral-600">pontos</span>
          </span>
        </div>

        {/* Divisor vertical limpo */}
        <div className="w-px self-stretch bg-neutral-200/85 shrink-0 my-1" aria-hidden="true" />

        {/* Centro: Mensagem enxuta para leitura rápida no celular */}
        <div className="flex-1 min-w-0 py-0.5">
          <h3 className="text-[14px] sm:text-[14.5px] font-bold text-[#111113] tracking-tight leading-tight font-display">
            Programa de Fidelidade
          </h3>
          <p className="text-[11.5px] text-neutral-500 leading-[1.3] mt-0.5 line-clamp-2">
            {rewardText}
          </p>
          <span className="inline-flex items-center gap-1 text-[12px] font-bold text-[#C81E1E] mt-1.5">
            Ver meus pontos
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </span>
        </div>

        {/* Direita: Caixa de presente 3D preta com fita e laço vermelho idêntica à referência */}
        <div className="shrink-0 flex items-center justify-center pr-0.5" aria-hidden="true">
          <svg viewBox="0 0 64 64" className="w-[54px] h-[54px]" fill="none">
            {/* Sombra suave de apoio */}
            <ellipse cx="31" cy="54.5" rx="18" ry="3.5" fill="#000000" opacity="0.14" />
            {/* Risquinhos vermelhos de brilho */}
            <path d="M51 14L56 10M54 21L60 20" stroke="#DC2626" strokeWidth="2.2" strokeLinecap="round" />

            {/* Corpo da caixa em 3D (frente mais iluminada, lateral direita escura) */}
            <path d="M12 27L34 29L34 52L12 48.5V27Z" fill="#232328" />
            <path d="M34 29L49 25V47.5L34 52V29Z" fill="#111114" />

            {/* Fita vertical vermelha na frente e na lateral */}
            <path d="M20.5 28L26.5 28.5V50.8L20.5 49.8V28Z" fill="#DC2626" />
            <path d="M40 27.2L44.5 26.1V48.8L40 50.2V27.2Z" fill="#991B1B" />

            {/* Sombra da tampa sobre o corpo */}
            <path d="M12 27L34 29L49 25L49 27.5L34 31.5L12 29.2V27Z" fill="#09090B" opacity="0.45" />

            {/* Tampa da caixa 3D */}
            <path d="M9.5 20.5L34 23L34 29.2L9.5 26.8V20.5Z" fill="#2B2B31" />
            <path d="M34 23L51 18.8V25L34 29.2V23Z" fill="#16161A" />
            <path d="M9.5 20.5L26.5 16.5L51 18.8L34 23L9.5 20.5Z" fill="#323238" />

            {/* Fita sobre a tampa */}
            <path d="M19.5 21.5L26.5 22.2V28.4L19.5 27.7V21.5Z" fill="#EF4444" />
            <path d="M19.5 21.5L36.5 17.5L43 18.1L26.5 22.2L19.5 21.5Z" fill="#DC2626" />
            <path d="M40 21.5L44.5 20.4V26.6L40 27.7V21.5Z" fill="#991B1B" />

            {/* Laço 3D vermelho superior */}
            <path
              d="M30 19.5C23.5 18.8 18 14.5 20 10.5C21.8 7.2 28.5 12.2 30 19.5Z"
              fill="#DC2626"
            />
            <path
              d="M30 19.5C25.5 18.2 22 15.2 23 13C24 11.2 27.8 14.2 30 19.5Z"
              fill="#991B1B"
            />
            <path
              d="M30.5 19.5C37 18.5 42.5 14 40 10C38 6.8 31.8 12 30.5 19.5Z"
              fill="#EF4444"
            />
            <path
              d="M30.5 19.5C34.5 18 37.5 14.8 36.5 12.8C35.5 11.2 32.2 14.5 30.5 19.5Z"
              fill="#B91C1C"
            />
            {/* Nó central do laço */}
            <rect x="27.5" y="15.8" width="5.5" height="4.8" rx="1.6" fill="#EF4444" />
          </svg>
        </div>
      </button>
    </motion.div>
  );
}
