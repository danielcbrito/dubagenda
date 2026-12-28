import { ArrowRight } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";

interface HomePlansCardProps {
  planName?: string | null;
  minPrice?: number | null;
  limitAppointments?: number | null;
  plansCount?: number;
  onPress: () => void;
}

/**
 * Banner dos Planos da Barbearia 100% organizado com base na referência DUB:
 * coroa geométrica simétrica sobre fundo circular cinza estratégico, divisor vertical fino,
 * copy enxuta com dados reais para leitura limpa no celular e cartão DUB inclinado à direita.
 */
export function HomePlansCard({
  planName,
  minPrice,
  limitAppointments,
  plansCount = 1,
  onPress,
}: HomePlansCardProps) {
  const prefersReducedMotion = useReducedMotion();
  const numericPrice = Number(minPrice ?? 0);
  const hasPrice = Number.isFinite(numericPrice) && numericPrice > 0;
  const formattedPrice = hasPrice ? numericPrice.toFixed(2).replace(".", ",") : null;

  const descriptionText = hasPrice
    ? plansCount > 1
      ? `A partir de R$ ${formattedPrice}/mês.`
      : `${planName || "Plano"} · R$ ${formattedPrice}/mês.`
    : limitAppointments
      ? `${limitAppointments} atendimento${limitAppointments > 1 ? "s" : ""}/mês.`
      : "Conheça nossos planos.";

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
      style={{
        background: "linear-gradient(125deg, #FFFFFF 46%, #F5F6F8 80%, #ECEEF1 100%)",
      }}
      className="relative rounded-[22px] border border-neutral-200/85 shadow-[0_2px_10px_rgba(0,0,0,0.03)] overflow-hidden"
    >
      {/* Fundo cinza diagonal estratégico na base direita atrás do cartão DUB */}
      <svg
        aria-hidden="true"
        viewBox="0 0 160 96"
        className="absolute right-0 bottom-0 w-40 h-24 text-[#E4E6EB] pointer-events-none select-none"
        fill="none"
      >
        <path d="M22 96C68 72 114 40 160 8V96H22Z" fill="currentColor" opacity="0.65" />
      </svg>

      <button
        type="button"
        onClick={onPress}
        aria-label={`Planos da Barbearia: ${descriptionText} Ver planos`}
        className="relative z-10 w-full text-left pl-3.5 pr-[74px] py-3.5 flex items-center gap-3 active:scale-[0.985] transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-inset rounded-[22px]"
      >
        {/* Esquerda: Coroa simétrica centralizada sobre fundo circular cinza estratégico */}
        <div className="w-[70px] shrink-0 flex items-center justify-center" aria-hidden="true">
          <div
            style={{
              background: "radial-gradient(circle at 35% 30%, #F7F8FA 0%, #ECEEF1 70%, #E2E4E9 100%)",
            }}
            className="w-[52px] h-[52px] rounded-full border border-neutral-200/90 shadow-[inset_0_1px_2px_rgba(0,0,0,0.04)] flex items-center justify-center"
          >
            <svg viewBox="0 0 44 40" className="w-[27px] h-[25px] text-[#111113]" fill="none">
              <circle cx="8" cy="11.5" r="2.3" fill="currentColor" />
              <circle cx="22" cy="7" r="2.6" fill="currentColor" />
              <circle cx="36" cy="11.5" r="2.3" fill="currentColor" />
              <path
                d="M9.5 28L7.8 14L15.8 20.5L22 9.5L28.2 20.5L36.2 14L34.5 28C26.2 26.2 17.8 26.2 9.5 28Z"
                fill="currentColor"
              />
              <path
                d="M10 32.5C18 30.8 26 30.8 34 32.5"
                stroke="currentColor"
                strokeWidth="3.1"
                strokeLinecap="round"
              />
            </svg>
          </div>
        </div>

        {/* Divisor vertical limpo */}
        <div className="w-px self-stretch bg-neutral-200/85 shrink-0 my-1" aria-hidden="true" />

        {/* Centro: Copy mínima para leitura confortável no celular */}
        <div className="flex-1 min-w-0 py-0.5">
          <h3 className="text-[14px] sm:text-[14.5px] font-bold text-[#111113] tracking-tight leading-tight font-display">
            Planos da Barbearia
          </h3>
          <p className="text-[11.5px] text-neutral-500 leading-[1.3] mt-0.5 line-clamp-2 tabular-nums">
            {descriptionText}
          </p>
          <span className="inline-flex items-center gap-1 text-[12px] font-bold text-[#C81E1E] mt-1.5">
            Ver planos
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </span>
        </div>

        {/* Direita: Cartão preto inclinado DUB com pincelada vermelha */}
        <div
          aria-hidden="true"
          style={{
            background: "linear-gradient(145deg, #222227 0%, #0D0D0F 65%, #18181B 100%)",
          }}
          className="absolute -right-2 top-1/2 -translate-y-1/2 w-[78px] h-[52px] rounded-[11px] shadow-[0_8px_18px_rgba(0,0,0,0.22)] border border-white/10 -rotate-[13deg] flex flex-col items-center justify-center pointer-events-none select-none overflow-hidden"
        >
          <span className="text-white font-black italic text-[14px] tracking-[0.06em] leading-none font-display">
            DUB
          </span>
          <svg viewBox="0 0 42 5" className="w-8 h-[4px] mt-1 text-[#DC2626]" fill="none">
            <path d="M1 3.5C14 1.5 28 1.2 41 2.6" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
        </div>
      </button>
    </motion.div>
  );
}
