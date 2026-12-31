import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { motion, useReducedMotion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { useNavigate } from "@/lib/router-compat";

interface ClientHeaderProps {
  profileName?: string | undefined;
  email?: string | undefined;
  userId?: string | undefined;
  realtimeConnected?: boolean | undefined;
  shopName?: string | undefined;
}

export function ClientHeader({ profileName, shopName }: ClientHeaderProps) {
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();
  const firstName = profileName ? String(profileName).trim().split(/\s+/)[0] : null;
  const today = new Date();
  const dayOfWeek = format(today, "EEEE", { locale: ptBR });
  const formattedDate = format(today, "dd 'de' MMMM", { locale: ptBR });

  return (
    <motion.header
      initial={prefersReducedMotion ? false : { opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
      className="flex flex-col w-full"
    >
      {/* Data superior alinhada à referência */}
      <p className="text-[10px] font-bold text-neutral-500 uppercase tracking-[0.09em] truncate mb-1">
        {dayOfWeek} • {formattedDate}
      </p>

      {/* Saudação legível sem corte + pílula compacta de barbearia com bom respiro */}
      <div className="flex items-center justify-between gap-3 w-full">
        <div className="min-w-0 max-w-[56%] shrink-0">
          <h1 className="text-[22px] sm:text-[25px] font-black italic text-[#111113] tracking-[-0.03em] leading-[1.06] font-display truncate">
            {firstName ? `Olá, ${firstName}!` : "Olá!"}
          </h1>
          <svg
            aria-hidden="true"
            viewBox="0 0 132 7"
            className="w-[104px] sm:w-[116px] h-[5.5px] mt-0.5 text-[#C81E1E]"
            fill="none"
          >
            <path
              d="M2 4.5C34 2.2 88 1.5 130 3.2"
              stroke="currentColor"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
          </svg>
        </div>

        {shopName && (
          <button
            type="button"
            onClick={() => navigate("/escolher-barbearia")}
            aria-label={`Barbearia selecionada: ${shopName}. Toque para trocar`}
            className="flex items-center gap-1.5 min-w-0 max-w-[44%] bg-white px-2.5 sm:px-3 py-1.5 min-h-[34px] rounded-full border border-neutral-300/85 shadow-[0_1px_3px_rgba(0,0,0,0.04)] hover:border-neutral-400 active:scale-[0.97] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-1"
          >
            <span className="text-[11.5px] font-semibold text-[#111113] truncate">
              {shopName}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-[#111113] shrink-0" strokeWidth={2.2} aria-hidden="true" />
          </button>
        )}
      </div>
    </motion.header>
  );
}
