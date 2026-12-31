import { useEffect } from "react";
import { HelmetProvider } from "react-helmet-async";
import { ThemeProvider } from "next-themes";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient, setupQueryPersistence, clearPersistedCache } from "@/lib/queryClient";
import { AuthProvider, useAuth, getCachedUser } from "@/contexts/AuthProvider";
import { prefetchClientRoutes } from "@/lib/routePrefetch";
import { useNavigate, useLocation } from "@/lib/router-compat";
import { useMaintenanceMode } from "@/hooks/useMaintenanceMode";
import { useStoreMaintenanceMode } from "@/hooks/useStoreMaintenanceMode";
import { useRefreshRequired } from "@/hooks/useRefreshRequired";
import { MaintenanceScreen } from "@/components/MaintenanceScreen";
import { RefreshRequiredScreen } from "@/components/RefreshRequiredScreen";

import { supabase } from "@/integrations/supabase/client";

import { SupportChatBubble } from "@/components/support/SupportChatBubble";
import { getVerifiedAuthUser } from "@/utils/authSession";
import { applyThemeForRoute } from "@/utils/statusBar";

/** Minimal loading fallback */
function PageLoader() {
  return (
    <div className="flex items-center justify-center min-h-dvh bg-background">
      <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

// Routes that are always accessible (before login)
const PUBLIC_ROUTES = [
  '/',
  '/auth',
  '/auth/callback',
  '/verificar-email',
  '/verificar-whatsapp',
  '/escolher-verificacao',
  '/esqueci-senha',
  '/resetar-senha',
  '/escolher-barbearia',
  '/flowchart',
];

export function MaintenanceWrapper({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { 
    isMaintenanceMode, 
    maintenanceMessage, 
    isLoading, 
    isAllowedUser,
    isAuthenticated,
    warningActive,
    warningMessage
  } = useMaintenanceMode();

  // Check if current route is public (before login)
  const isPublicRoute = PUBLIC_ROUTES.some(route => 
    location.pathname === route || location.pathname.startsWith('/auth') || location.pathname.startsWith('/b/') || location.pathname.startsWith('/barbearias') || location.pathname.startsWith('/i/') || location.pathname.startsWith('/barbearia-dub/')
  );

  // Also treat /:slug and /:slug/:code (barbershop public pages / invite links) as public
  const _segs = location.pathname.split('/').filter(Boolean);
  const _reserved = ['cliente', 'suporte', 'admin', 'auth', 'barbearias', 'b', 'i', 'escolher-barbearia', 'escolher-verificacao', 'verificar-email', 'verificar-whatsapp', 'completar-perfil', 'esqueci-senha', 'resetar-senha', 'flowchart', 'responsive-preview'];
  const isBarbershopSlug = (_segs.length === 1 || _segs.length === 2) &&
    !_reserved.includes(_segs[0] ?? "");

  // Public routes NEVER wait for maintenance check — render immediately
  if (isPublicRoute || isBarbershopSlug) {
    return (
      <div className="flex flex-col h-full min-h-0">
        <div className="flex-1 flex flex-col min-h-0">
          {children}
        </div>
      </div>
    );
  }

  // Se o app NÃO está em modo de manutenção, renderiza direto (zero tela branca ou espera desnecessária)
  if (!isMaintenanceMode) {
    return (
      <div className="flex flex-col h-full min-h-0">
        <div className="flex-1 flex flex-col min-h-0">
          {children}
        </div>
      </div>
    );
  }

  // Modo manutenção ativo: se ainda está checando permissões do usuário, exibe loader com spinner em vez de tela branca
  if (isLoading) {
    return <PageLoader />;
  }

  // Allowed users can access everything even during maintenance
  if (isAllowedUser) {
    return (
      <div className="flex flex-col h-full min-h-0">
        <div className="flex-1 flex flex-col min-h-0">
          {children}
        </div>
      </div>
    );
  }

  // If maintenance is active and user is not allowed
  return (
    <MaintenanceScreen 
      message={maintenanceMessage || undefined}
      onExit={() => {
        navigate('/');
      }}
    />
  );
}

export function StoreMaintenanceGate({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const { isStoreMaintenanceMode, maintenanceMessage, isLoading } = useStoreMaintenanceMode();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-dvh bg-background">
        <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (isStoreMaintenanceMode) {
    return (
      <MaintenanceScreen
        message={maintenanceMessage || undefined}
        onExit={() => {
          navigate("/cliente");
        }}
      />
    );
  }

  return <>{children}</>;
}

/**
 * Limpa o cache (memória + persistido) no logout e faz prefetch das rotas quentes.
 */
export function AuthSessionGuard({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') clearPersistedCache();
    });

    prefetchClientRoutes();

    return () => subscription.unsubscribe();
  }, []);

  return <>{children}</>;
}

const PUBLIC_PREFIXES = ['/auth', '/b/', '/i/', '/barbearia-dub/'];
const PUBLIC_EXACT = [
  '/esqueci-senha', '/resetar-senha', '/verificar-email', '/verificar-whatsapp',
  '/escolher-verificacao', '/escolher-barbearia', '/completar-perfil',
  '/flowchart', '/responsive-preview',
];
const RESERVED_SEGMENTS = ['cliente', 'suporte', 'admin', 'auth', 'barbearias', 'b', 'i', 'escolher-barbearia', 'escolher-verificacao', 'verificar-email', 'verificar-whatsapp', 'completar-perfil', 'esqueci-senha', 'resetar-senha', 'flowchart', 'responsive-preview'];

/**
 * Redireciona usuários logados da landing direto para /cliente.
 * A decisão é SÍNCRONA (sessão lida do storage) — zero tela branca.
 */
export function AuthRedirectGuard({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();

  const isPublicRoute =
    PUBLIC_PREFIXES.some((p) => location.pathname.startsWith(p)) ||
    PUBLIC_EXACT.includes(location.pathname);

  const segments = location.pathname.split('/').filter(Boolean);
  const isBarbershopSlug = (segments.length === 1 || segments.length === 2) &&
    !RESERVED_SEGMENTS.includes(segments[0] ?? "");

  const shouldRedirect =
    !isPublicRoute && !isBarbershopSlug && location.pathname === '/' && !!getCachedUser();

  useEffect(() => {
    if (shouldRedirect) navigate('/cliente', { replace: true });
  }, [shouldRedirect, navigate]);

  if (shouldRedirect) return <PageLoader />;

  return <>{children}</>;
}



export function ScrollLockGuard() {
  const location = useLocation();

  useEffect(() => {
    if (location.pathname === "/suporte") {
      // A própria tela de suporte gerencia o lock de scroll.
      // O guard global continua limpando estilos residuais em todas as rotas.
    }


    document.documentElement.classList.remove("lock-scroll");
    document.body.classList.remove("lock-scroll");

    document.documentElement.style.overflow = "";
    document.documentElement.style.overflowX = "";
    document.documentElement.style.overflowY = "";
    document.body.style.overflow = "";
    document.body.style.overflowX = "";
    document.body.style.overflowY = "";
    document.documentElement.style.position = "";
    document.body.style.position = "";
    document.documentElement.style.width = "";
    document.body.style.width = "";
    document.documentElement.style.height = "";
    document.body.style.height = "";
    document.body.style.minHeight = "";
    document.documentElement.style.top = "";
    document.body.style.top = "";
    document.documentElement.style.left = "";
    document.body.style.left = "";
    document.documentElement.style.right = "";
    document.body.style.right = "";
    document.documentElement.style.bottom = "";
    document.body.style.bottom = "";
    document.documentElement.style.paddingRight = "";
    document.body.style.paddingRight = "";
    document.documentElement.style.removeProperty("touch-action");
    document.body.style.removeProperty("touch-action");
    document.documentElement.style.removeProperty("overscroll-behavior");
    document.body.style.removeProperty("overscroll-behavior");
    document.documentElement.style.removeProperty("overscroll-behavior-y");
    document.body.style.removeProperty("overscroll-behavior-y");
    document.body.style.removeProperty("-webkit-overflow-scrolling");
  }, [location.pathname]);

  return null;
}

export function ThemeColorSync() {
  const location = useLocation();

  useEffect(() => {
    applyThemeForRoute(location.pathname);
  }, [location.pathname]);

  return null;
}


export function ClientAppEffects({ children }: { children: React.ReactNode }) {
  const { showRefreshOverlay, handleRefresh } = useRefreshRequired();
  useEffect(() => { setupQueryPersistence(); }, []);
  return <AuthSessionGuard><ThemeColorSync /><ScrollLockGuard />
    {showRefreshOverlay && <RefreshRequiredScreen onRefresh={handleRefresh} />}{children}
  </AuthSessionGuard>;
}
