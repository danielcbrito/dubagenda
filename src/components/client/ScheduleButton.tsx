import { ArrowRight } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";

interface ScheduleButtonProps {
  onClick: () => void;
}

/**
 * Banner principal de agendamento 100% fiel à imagem de referência da Barbearia DUB:
 * fundo escuro texturizado, detalhe vermelho angular no canto inferior direito,
 * marca d'água de coroa superior direita, calendário branco com 3 risquinhos vermelhos
 * e botão pill branco interno "Agendar agora →".
 */
export function ScheduleButton({ onClick }: ScheduleButtonProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.section
      aria-label="Agende seu horário"
      initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.06, duration: 0.24, ease: "easeOut" }}
      style={{
        background:
          "radial-gradient(ellipse at 22% 18%, rgba(255,255,255,0.075) 0%, transparent 52%), radial-gradient(circle at 82% 88%, rgba(200,30,30,0.14) 0%, transparent 42%), linear-gradient(135deg, #18181B 0%, #0E0E10 56%, #141112 100%)",
      }}
      className="relative rounded-[24px] px-4 sm:px-5 pt-[18px] pb-4 overflow-hidden shadow-[0_10px_26px_rgba(0,0,0,0.16)] border border-white/[0.07]"
    >
      {/* Textura discreta fosca no fundo */}
      <svg
        aria-hidden="true"
        viewBox="0 0 360 150"
        preserveAspectRatio="none"
        className="absolute inset-0 w-full h-full opacity-[0.06] pointer-events-none select-none"
      >
        <path d="M-10 30 Q90 5 180 42 T370 18" stroke="white" strokeWidth="18" fill="none" opacity="0.25" />
        <path d="M20 135 Q150 95 290 140" stroke="white" strokeWidth="22" fill="none" opacity="0.18" />
      </svg>

      {/* Marca d'água da coroa organizada no canto superior direito */}
      <svg
        aria-hidden="true"
        viewBox="0 0 64 56"
        className="absolute right-4 top-3 w-[52px] h-[44px] text-white/[0.09] -rotate-12 pointer-events-none select-none"
        fill="none"
      >
        <circle cx="12" cy="15" r="2.8" fill="currentColor" />
        <circle cx="32" cy="9" r="3" fill="currentColor" />
        <circle cx="52" cy="15" r="2.8" fill="currentColor" />
        <path
          d="M12 39L12 19L23 28L32 13L41 28L52 19L52 39C40 36.5 24 36.5 12 39Z"
          stroke="currentColor"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <path d="M13 46C25 43.5 39 43.5 51 46" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      </svg>

      {/* Pincelada vermelha angular no canto inferior direito */}
      <svg
        aria-hidden="true"
        viewBox="0 0 116 68"
        className="absolute right-0 bottom-0 w-24 h-14 text-[#C81E1E] pointer-events-none select-none"
        fill="none"
      >
        <path d="M116 68H24C56 54 86 30 116 0V68Z" fill="currentColor" />
        <path d="M46 68C72 54 94 34 116 14V26C96 44 74 57 46 68Z" fill="#7F1D1D" opacity="0.45" />
      </svg>

      {/* Linha superior: calendário detalhado com acentos vermelhos + título e subtítulo */}
      <div className="relative z-10 flex items-center gap-3.5 mb-3.5">
        <div className="relative shrink-0 pl-0.5 pt-1">
          <svg
            aria-hidden="true"
            viewBox="0 0 46 46"
            className="w-[44px] h-[44px] text-white"
            fill="none"
          >
            <rect x="4" y="9" width="35" height="31" rx="6" stroke="currentColor" strokeWidth="3" />
            <path d="M14 4.5V11.5M29 4.5V11.5M4 18.5H39" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            <rect x="11" y="23.5" width="4" height="3.5" rx="0.9" fill="currentColor" />
            <rect x="19.5" y="23.5" width="4" height="3.5" rx="0.9" fill="currentColor" />
            <rect x="28" y="23.5" width="4" height="3.5" rx="0.9" fill="currentColor" />
            <rect x="11" y="30.5" width="4" height="3.5" rx="0.9" fill="currentColor" />
            <rect x="19.5" y="30.5" width="4" height="3.5" rx="0.9" fill="currentColor" />
          </svg>
          {/* 3 risquinhos vermelhos de destaque */}
          <svg
            aria-hidden="true"
            viewBox="0 0 18 16"
            className="absolute -top-0.5 -right-1.5 w-4 h-4 text-[#DC2626]"
            fill="none"
          >
            <path d="M2 12L5 4M8 10L13 3M11 13L16 10" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />
          </svg>
        </div>

        <div className="min-w-0 pr-8">
          <h2 className="text-[20px] sm:text-[21px] font-bold text-white tracking-[-0.025em] leading-[1.15] font-display">
            Agende seu horário
          </h2>
          <p className="text-[12px] sm:text-[12.5px] text-neutral-300 leading-[1.35] mt-0.5 font-normal">
            Escolha seu profissional e encontre o melhor horário.
          </p>
        </div>
      </div>

      {/* Botão branco pill interno idêntico à referência */}
      <button
        type="button"
        onClick={onClick}
        className="relative z-10 w-full h-[46px] rounded-full bg-white hover:bg-neutral-100 active:scale-[0.985] text-[#111113] text-[14.5px] font-bold tracking-[-0.01em] flex items-center justify-center gap-1.5 shadow-[0_2px_10px_rgba(0,0,0,0.24)] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#121215]"
      >
        <span>Agendar agora</span>
        <ArrowRight className="w-4 h-4 stroke-[2.3]" aria-hidden="true" />
      </button>
    </motion.section>
  );
}
