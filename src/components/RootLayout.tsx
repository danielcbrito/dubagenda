import { Outlet, useLocation } from "@/lib/router-compat";
import { BottomNavigation } from "@/components/BottomNavigation";
import { cn } from "@/lib/utils";
import { isImmersiveRoute } from "@/utils/statusBar";
import { CancellationDebtGate } from '@/components/CancellationDebtGate';

/** Mobile-first root layout: centered container with fixed bottom nav on client routes. */
export function RootLayout({ children }: { children?: React.ReactNode }) {
  const location = useLocation();
  const path = location.pathname;
  const isClientRoute = path.startsWith("/cliente");
  // Rotas de fluxo imersivo (agendamento, checkout, pagamento) escondem a bottom nav
  const hideNavPatterns = [
    "/cliente/agendar",
    "/cliente/pagamento",
    "/cliente/pix-checkout",
    "/cliente/subscription-pix",
    "/cliente/assinar",
  ];
  const shouldShowNav =
    isClientRoute && !hideNavPatterns.some((p) => path.startsWith(p));

  const isImmersive = isImmersiveRoute(path);

  return (
    <div
      className={cn(
        "relative h-full w-full touch-pan-y overflow-hidden antialiased flex flex-col",
        isImmersive ? "bg-transparent" : "bg-white"
      )}
    >
      {/* Background limpo e 100% branco sem orbs cinzas — esconde em rotas imersivas (mapa/perfil público) */}
      {isClientRoute && !path.startsWith("/cliente/agendar") && !isImmersive && (
        <div className="fixed inset-0 pointer-events-none overflow-hidden z-0 bg-white" />
      )}

      <div className="relative z-10 flex-1 min-h-0 h-full w-full">
        {children ?? <Outlet />}
      </div>
      {shouldShowNav && <BottomNavigation />}
      {isClientRoute && <CancellationDebtGate />}
    </div>
  );
}
