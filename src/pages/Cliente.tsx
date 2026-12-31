import { useEffect, useState, useRef, useMemo, useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@/lib/router-compat";
import { motion, AnimatePresence } from "framer-motion";
import { Calendar, ArrowRight, Crown, Store, ChevronRight, Scissors, MapPin, Search, Clock, Star, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { useDataError } from "@/hooks/useDataError";
import { useBlockedBarbers } from "@/hooks/useBlockedBarbers";
import { useDividas } from "@/hooks/useDividas";

import { supabase } from "@/integrations/supabase/client";
import { getVerifiedAuthUser } from "@/utils/authSession";
import { useAuth } from "@/contexts/AuthProvider";
import { prefetchBookingData } from "@/lib/bookingPrefetch";

import { PointsDetailModal } from "@/components/PointsDetailModal";
import { PendingPaymentCard } from "@/components/PendingPaymentCard";
import { MyPlansSheet } from "@/components/MyPlansSheet";
import { SubscribePlanSheet } from "@/components/SubscribePlanSheet";
import { WalletSheet } from "@/components/WalletSheet";
import { AnnouncementDialog } from "@/components/AnnouncementDialog";
import { CancelledAppointmentBanner } from "@/components/CancelledAppointmentBanner";
import { AnnouncementModal } from "@/components/AnnouncementModal";




// Premium components
import { ClientHeader } from "@/components/client/ClientHeader";
import { LoyaltyCard } from "@/components/client/LoyaltyCard";
import { PlanTrackerCard } from "@/components/client/PlanTrackerCard";
import { HomeAdRotator } from "@/components/client/HomeAdRotator";
import { HomePlansCard } from "@/components/client/HomePlansCard";
import { useHomeAds } from "@/hooks/useHomeAds";
import { PlanExpiredView } from "@/components/client/PlanExpiredView";
import { PlanExpiredBanner } from "@/components/client/PlanExpiredBanner";
import { ScheduleButton } from "@/components/client/ScheduleButton";
import { AppointmentCardPremium } from "@/components/client/AppointmentCardPremium";
import { BarberReviewModal } from "@/components/client/BarberReviewModal";
import { PendingReviewBanner } from "@/components/client/PendingReviewBanner";
import { usePendingReviews } from "@/hooks/usePendingReviews";
import { useNotificationManager } from "@/hooks/useNotificationManager";
import { useCancelarReservaPendente, useCancelSubscriptionMutation } from "@/hooks/useClientMutations";
import { usePendingSubscription } from "@/hooks/usePendingSubscription";

interface Appointment {
  id: string;
  data: string;
  hora: string;
  servico: { nome: string };
  status: string;
  duracao?: number | undefined;
  preco?: number | undefined;
  observacoes?: string | undefined;
  cancelado_em?: string | undefined;
  visivel_para_usuario?: boolean | undefined;
  cliente_confirmou?: boolean | undefined;
  barbeiro_confirmou?: boolean | undefined;
  ponto_liberado?: boolean | undefined;
  remarcacao_solicitada?: boolean | undefined;
  motivo_remarcacao?: string | undefined;
  payment_method?: string | null | undefined;
  tipo_agendamento?: string | null | undefined;
  is_free?: boolean | null | undefined;
  barbeiro?: { apelido: string | undefined; tenant?: { nome: string } | null } | null;
  pagamentos?: Array<{
    metodo: string;
    status: string;
  }>;
}

// ─── Shop query function (extracted for reuse) ───
const fetchShopData = async (tenantId: string) => {
  const { data: barbers, error } = await supabase
    .from("barbeiros")
    .select("id, apelido, foto_url, barbeiro_avaliacoes(rating)")
    .eq("ativo", true)
    .is("deleted_at", null)
    .eq("tenant_id", tenantId);
  if (error) throw error;

  const shopBarbers = (barbers || []).map((b: any) => {
    const ratings: number[] = (b.barbeiro_avaliacoes || []).map((r: any) => r.rating);
    const avgRating = ratings.length > 0
      ? ratings.reduce((sum, r) => sum + r, 0) / ratings.length
      : null;
    return { id: b.id, apelido: b.apelido, foto_url: b.foto_url, avgRating, totalReviews: ratings.length };
  });

  return { shopBarbers };
};

// ─── Profile query function (extracted for reuse) ───
const fetchProfileData = async (userId: string) => {
  let { data: prof, error } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
  if (error) throw error;

  // Perfil ausente NÃO invalida a sessão: recria a partir dos dados do Auth.
  if (!prof) {
    const { data: authData } = await supabase.auth.getUser();
    const meta = (authData?.user?.user_metadata ?? {}) as Record<string, any>;
    const nome = (meta["nome"] || meta["full_name"] || meta["name"] || "").trim() || "Cliente";
    const telefone = (meta["telefone"] || meta["phone"] || "").toString().replace(/\D/g, "") || null;

    const { data: created } = await supabase
      .from("profiles")
      .insert({ id: userId, nome, telefone })
      .select("*")
      .maybeSingle();

    if (created) {
      prof = created;
    } else {
      const { data: retry } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
      prof = retry ?? null;
    }

    if (!prof) throw new Error("Não foi possível carregar seu perfil. Tente novamente.");
  }

  let preferredShop: { id: string; nome: string } | null = null;
  const tenantId = prof?.barbearia_preferida_id;
  if (tenantId) {
    const { data: tenant } = await supabase.from("tenants").select("id, nome").eq("id", tenantId).single();
    if (tenant) preferredShop = tenant;
  }

  return { profile: prof, preferredShop };
};

// ─── Appointments query function (extracted for reuse) ───
const fetchAppointmentsData = async (userId: string) => {
  const appointmentSelect = `
    id, data, hora, status, preco, observacoes,
    cliente_confirmou, barbeiro_confirmou,
    remarcacao_solicitada, motivo_remarcacao, payment_method, tipo_agendamento, is_free,
    servico:servicos(nome),
    barbeiro:barbeiros(apelido, tenant:tenants(nome)),
    pagamentos(metodo, status)
  `;

  const [appointmentsResult, paymentsResult, pendingBookingsResult, cancellationsResult] = await Promise.all([
    supabase.from("agendamentos").select(appointmentSelect)
      .eq("user_id", userId)
      .in("status", ["pending", "confirmed", "completed", "no_show"])
      .or(`visivel_para_usuario.eq.true,payment_method.eq.plano`)
      .order("data", { ascending: false })
      .limit(20),
    supabase.from("pagamentos").select("id, metodo, status, agendamento_id").eq("user_id", userId).order("created_at", { ascending: false }).limit(50),
    supabase.from("pending_bookings").select(`
      id, data, hora, servico_id, preco, payment_method, created_at,
      pix_qr_code, pix_payload, asaas_payment_id, expires_at, barbeiro_id,
      servico:servicos(nome)
    `).eq("user_id", userId).gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false }),
    supabase.from("agendamentos").select(appointmentSelect)
      .eq("user_id", userId)
      .eq("status", "cancelled_by_admin")
      .eq("visivel_para_usuario", true)
      .gte("cancelado_em", new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString())
      .limit(5),
  ]);

  const recentlyCancelled = (cancellationsResult.data || []).filter((apt: any) =>
    apt.observacoes?.includes("Cancelado em massa:")
  );
  const recentCancelledAppointments = (cancellationsResult.data || []) as Appointment[];
  const activeAppointments = (appointmentsResult.data || []) as Appointment[];
  const appointmentMap = new Map<string, Appointment>();

  [...recentCancelledAppointments, ...activeAppointments].forEach((apt) => {
    appointmentMap.set(apt.id, apt);
  });

  return {
    appointments: Array.from(appointmentMap.values()).sort((a, b) =>
      `${b.data}T${b.hora}`.localeCompare(`${a.data}T${a.hora}`)
    ),
    payments: paymentsResult.data || [],
    pendingBookings: pendingBookingsResult.data || [],
    recentCancellations: recentlyCancelled as Appointment[],
  };
};

// ─── Loyalty query function (extracted for reuse) ───
const fetchLoyaltyData = async (userId: string, tenantId: string | null) => {
  // Run ALL queries in parallel — no waterfalls
  const [
    creditsResult,
    pontosResult,
    completedCountResult,
    activeResgateResult,
    redemptionsResult,
    pontosNecessariosResult,
    activeSubResult,
    pendingSubResult,
    shopPlansResult,
  ] = await Promise.all([
    supabase.rpc('get_user_available_credits', { p_user_id: userId }),
    supabase.from("pontos").select("pontos").eq("user_id", userId).maybeSingle(),
    supabase.from("agendamentos").select("*", { count: 'exact', head: true }).eq("user_id", userId).eq("status", "completed"),
    supabase.from("agendamentos").select("id").eq("user_id", userId).eq("payment_method", "resgate").in("status", ["pending", "confirmed", "completed"]).limit(1),
    supabase.from("resgates").select("id, status").eq("user_id", userId).eq("status", "available"),
    tenantId
      ? supabase
        .from("promocoes")
        .select("pontos_necessarios")
        .eq("ativo", true)
        .eq("tenant_id", tenantId)
        .limit(1)
        .maybeSingle()
      : Promise.resolve({ data: null, error: null } as any),
    // Fetch active subscription in same parallel batch
    supabase
      .from("assinaturas")
      .select("id, status, next_billing_date, plano_id, barbeiro_id, payment_method, cash_payment_confirmed, ciclo_inicio, ciclo_fim, usos_ciclo_atual, plano:planos(id, nome, descricao, limite_agendamentos_mes, preco_mensal, beneficios_json, servico:servicos!planos_servico_id_fkey(nome))")
      .eq("user_id", userId)
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    // Fetch pending subscription in same parallel batch
    supabase
      .from("assinaturas")
      .select("id, status, plano_id, barbeiro_id, created_at, payment_method, pix_qr_code, pix_payload, asaas_payment_id, pix_expires_at, plano:planos(nome, preco_mensal), barbeiro:barbeiros(apelido)")
      .eq("user_id", userId)
      .in("status", ["suspended", "pending_cash", "pending_renewal"] as any)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    // Check if current barbershop has active plans (read-only availability check)
    tenantId
      ? supabase
        .from("planos")
        .select("id, nome, preco_mensal, limite_agendamentos_mes")
        .eq("ativo", true)
        .eq("tenant_id", tenantId)
        .order("preco_mensal", { ascending: true })
      : Promise.resolve({ data: [] as any[], error: null } as any),
  ]);

  const points = pontosResult.data?.pontos || 0;
  const completedAppointments = completedCountResult.count || 0;
  const credits = creditsResult.data || 0;

  let availableRedemptions = 0;
  if (!activeResgateResult.data || activeResgateResult.data.length === 0) {
    availableRedemptions = redemptionsResult.data?.length || 0;
  }

  const loyaltyEnabled = !!tenantId && !!pontosNecessariosResult.data;
  const activeShopPlans = (shopPlansResult?.data || []) as any[];
  const lowestActivePlan = activeShopPlans[0] ?? null;
  const plansEnabled = !!tenantId && activeShopPlans.length > 0;
  const plansCount = activeShopPlans.length;
  const pontosNecessarios = (pontosNecessariosResult.data?.pontos_necessarios && pontosNecessariosResult.data.pontos_necessarios >= 2)
    ? pontosNecessariosResult.data.pontos_necessarios
    : 8;

  let activeSubscription: any = null;
  let expiredSubscription: any = null;
  let pendingSubscription: any = null;
  let planUsageCount = 0;

  const activeSubData = activeSubResult.data;

  if (activeSubData) {
    activeSubscription = activeSubData;

    // Source of truth: ciclo_inicio/ciclo_fim from the subscription itself.
    // Fallback: derive from next_billing_date (legacy rows without ciclo_inicio).
    let cycleStartDate: string;
    let cycleEndDate: string;
    if (activeSubData.ciclo_inicio && activeSubData.ciclo_fim) {
      cycleStartDate = activeSubData.ciclo_inicio;
      cycleEndDate = activeSubData.ciclo_fim;
    } else {
      if (!activeSubData.next_billing_date) throw new Error("Assinatura sem data de vencimento");
      const cs = new Date(`${activeSubData.next_billing_date}T12:00:00`);
      cs.setMonth(cs.getMonth() - 1);
      cycleStartDate = cs.toISOString().slice(0, 10);
      cycleEndDate = activeSubData.next_billing_date;
    }

    const { data: usageCount, error: usageError } = await supabase.rpc('count_subscription_uses_in_cycle', {
      p_assinatura_id: activeSubData.id,
      p_cycle_start: cycleStartDate,
      p_cycle_end: cycleEndDate,
    });
    const rpcUsageCount = usageError ? 0 : Number(usageCount || 0);
    planUsageCount = Math.max(Number(activeSubData.usos_ciclo_atual || 0), rpcUsageCount);
  }

  // Independent handling of pending subscription
  const pendingSub = pendingSubResult.data;
  pendingSubscription = pendingSub;

  if (pendingSub?.status === "pending_renewal") {
    const { data: renewalCheck } = await supabase.functions.invoke("check-subscription-pix", {
      body: { subscriptionId: pendingSub.id },
    });

    if (
      renewalCheck?.status === "paid" ||
      renewalCheck?.status === "expired" ||
      renewalCheck?.status === "already_processed"
    ) {
      // Re-fetch active sub after renewal
      const { data: recoveredSub } = await supabase
        .from("assinaturas")
        .select("id, status, next_billing_date, plano_id, barbeiro_id, payment_method, cash_payment_confirmed, ciclo_inicio, ciclo_fim, usos_ciclo_atual, plano:planos(id, nome, descricao, limite_agendamentos_mes, preco_mensal, beneficios_json, servico:servicos!planos_servico_id_fkey(nome))")
        .eq("user_id", userId)
        .eq("status", "active")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (recoveredSub) {
        activeSubscription = recoveredSub;
        pendingSubscription = null;

        let rCycleStart: string;
        let rCycleEnd: string;
        if (recoveredSub.ciclo_inicio && recoveredSub.ciclo_fim) {
          rCycleStart = recoveredSub.ciclo_inicio;
          rCycleEnd = recoveredSub.ciclo_fim;
        } else {
          if (!recoveredSub.next_billing_date) throw new Error("Assinatura sem data de vencimento");
          const cs = new Date(`${recoveredSub.next_billing_date}T12:00:00`);
          cs.setMonth(cs.getMonth() - 1);
          rCycleStart = cs.toISOString().slice(0, 10);
          rCycleEnd = recoveredSub.next_billing_date;
        }
        const { data: usageCount, error: usageError } = await supabase.rpc('count_subscription_uses_in_cycle', {
          p_assinatura_id: recoveredSub.id,
          p_cycle_start: rCycleStart,
          p_cycle_end: rCycleEnd,
        });
        const rpcUsageCount = usageError ? 0 : Number(usageCount || 0);
        planUsageCount = Math.max(Number(recoveredSub.usos_ciclo_atual || 0), rpcUsageCount);
      }
    }
  }

  if (!activeSubscription && !pendingSubscription) {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const { data: expiredSub } = await supabase
      .from("assinaturas")
      .select("id, status, plano_id, updated_at, next_billing_date, plano:planos(id, nome, descricao, limite_agendamentos_mes, preco_mensal, beneficios_json, servico:servicos(nome))")
      .eq("user_id", userId)
      .eq("status", "cancelled")
      .not("next_billing_date", "is", null)
      .gte("updated_at", thirtyDaysAgo.toISOString())
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const isRealExpired = expiredSub?.next_billing_date &&
      new Date(expiredSub.next_billing_date + "T00:00:00") < new Date();

    expiredSubscription = isRealExpired ? expiredSub : null;
  }

  return {
    points,
    completedAppointments,
    credits,
    redemptions: availableRedemptions,
    activeSubscription,
    pendingSubscription,
    expiredSubscription,
    planUsageCount,
    pontosNecessarios,
    loyaltyEnabled,
    plansEnabled,
    plansCount,
    lowestActivePlan,
  };
};

const Cliente = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // Auth síncrona: usuário disponível no primeiro render (sem waterfall de rede).
  const { user, hydrated, verified } = useAuth();

  // Dívida de taxa de cancelamento pendente (exibida na tela inicial + cobrada ao agendar)
  const { pendingDebt, hasDebt, refresh: refreshDividas } = useDividas(user?.id);

  // Aquece o cache da tela de agendamento (profissionais/serviços/unidades)
  useEffect(() => {
    if (user?.id) prefetchBookingData(user.id);
  }, [user?.id]);



  // ─── Profile via useQuery (Layer 1) ───
  const {
    data: profileQueryData,
    isLoading: profileLoading,
  } = useQuery({
    queryKey: ['cliente', 'profile', user?.id],
    queryFn: () => fetchProfileData(user!.id),
    enabled: !!user?.id,
    staleTime: 10 * 1000, // 10s — preferred shop can change in other routes
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
  });

  // Aliases to maintain compatibility with existing prop interfaces
  const profile = profileQueryData?.profile ?? null;
  const preferredShop = profileQueryData?.preferredShop ?? null;
  const tenantId = profile?.barbearia_preferida_id ?? null;

  // ─── Appointments via useQuery (Layer 2) ───
  const {
    data: appointmentsQueryData,
    isLoading: appointmentsLoading,
  } = useQuery({
    queryKey: ['cliente', 'appointments', user?.id],
    queryFn: () => fetchAppointmentsData(user!.id),
    enabled: !!user?.id,
    staleTime: 15 * 1000, // 15s — keep fresh for real-time feel
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
  });

  const appointments = appointmentsQueryData?.appointments ?? [];
  const payments = appointmentsQueryData?.payments ?? [];
  const pendingBookings = appointmentsQueryData?.pendingBookings ?? [];
  const recentCancellations = appointmentsQueryData?.recentCancellations ?? [];

  // ─── Loyalty via useQuery (Layer 3) ───
  const {
    data: loyaltyQueryData,
    isLoading: loyaltyLoading,
  } = useQuery({
    queryKey: ['cliente', 'loyalty', user?.id, tenantId],
    queryFn: () => fetchLoyaltyData(user!.id, tenantId),
    enabled: !!user?.id,
    staleTime: 30 * 1000, // 30s — responsive to plan/points changes
    refetchOnWindowFocus: true,
  });

  const points = loyaltyQueryData?.points ?? 0;
  const completedAppointments = loyaltyQueryData?.completedAppointments ?? 0;
  const availableCredits = loyaltyQueryData?.credits ?? 0;
  const activeSubscription = loyaltyQueryData?.activeSubscription ?? null;
  const { data: directPendingSubscription } = usePendingSubscription(user?.id);
  const pendingSubscription = loyaltyQueryData?.pendingSubscription ?? directPendingSubscription ?? null;
  const expiredSubscription = loyaltyQueryData?.expiredSubscription ?? null;
  const planUsageCount = loyaltyQueryData?.planUsageCount ?? 0;
  const redemptions = loyaltyQueryData?.redemptions ?? 0;
  const pontosNecessarios = loyaltyQueryData?.pontosNecessarios ?? 8;

  // Anúncios rotativos institucionais (o acesso a planos utiliza o banner dedicado quando ativo)
  const { ads: homeAds } = useHomeAds(tenantId, {
    hasSubscription: !!activeSubscription || !!pendingSubscription,
  });
  const appAds = useMemo(() => homeAds.filter((ad) => ad.kind !== "plans"), [homeAds]);
  const loyaltyEnabled = loyaltyQueryData?.loyaltyEnabled ?? false;
  const plansEnabled = loyaltyQueryData?.plansEnabled ?? false;
  const plansCount = loyaltyQueryData?.plansCount ?? 0;
  const lowestActivePlan = loyaltyQueryData?.lowestActivePlan ?? null;

  // ─── Shop via useQuery (Layer 4) ───
  const {
    data: shopQueryData,
    isLoading: shopLoading,
  } = useQuery({
    queryKey: ['cliente', 'shop', tenantId],
    queryFn: () => fetchShopData(tenantId ?? ""),
    enabled: !!tenantId,
    staleTime: 30 * 60 * 1000, // 30 min
  });

  const { blockedIds: blockedBarberIds } = useBlockedBarbers();
  const shopBarbers = (shopQueryData?.shopBarbers ?? []).filter(b => !blockedBarberIds.includes(b.id));

  // ─── Remaining manual state ───
  const [pointsModalOpen, setPointsModalOpen] = useState(false);
  const [plansSheetOpen, setPlansSheetOpen] = useState(false);
  const [subscribeSheetOpen, setSubscribeSheetOpen] = useState(false);

  const [walletSheetOpen, setWalletSheetOpen] = useState(false);

  const [renewalDrawerOpen, setRenewalDrawerOpen] = useState(false);
  const [expiredViewOpen, setExpiredViewOpen] = useState(false);
  const [barberProfileOpen, setBarberProfileOpen] = useState<string | null>(null);
  const [reviewModalData, setReviewModalData] = useState<{
    appointmentId: string;
    barberId: string;
    barberName: string;
    barberPhoto: string | null;
  } | null>(null);

  const { cancelSubscription, cancelling: isCancelingSubscription } = useCancelSubscriptionMutation();



  // Realtime connection status
  const [realtimeConnected, setRealtimeConnected] = useState(true);

  // Realtime Subscriptions for assinaturas
  useEffect(() => {
    if (!user?.id) return;

    const channel = supabase
      .channel(`public:assinaturas:user_id=eq.${user.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'assinaturas',
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          console.log('Assinatura change received!', payload);
          queryClient.invalidateQueries({ queryKey: ['cliente', 'loyalty', user.id] });
          queryClient.invalidateQueries({ queryKey: ['assinatura-status'] });
          queryClient.invalidateQueries({ queryKey: ['client-active-subscription'] });

          if (payload.eventType === 'INSERT') {
            toast.success("Plano ativado com sucesso!");
          } else if (payload.eventType === 'UPDATE') {
            const oldStatus = (payload.old as any)?.status;
            const newStatus = (payload.new as any)?.status;
            if (oldStatus !== 'active' && newStatus === 'active') {
              toast.success("Sua assinatura agora está ativa!");
            }
          }
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setRealtimeConnected(true);
        } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR') {
          setRealtimeConnected(false);
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id, queryClient]);
  const channelStatusRef = useRef<Record<string, boolean>>({});
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const channelsCreatedAtRef = useRef<number>(Date.now());

  // Derived dataLoaded — true when all layers have loaded at least once
  const dataLoaded = !profileLoading && !appointmentsLoading && !loyaltyLoading;

  // Plan exhausted detection (respeita planos sem limite definido / vitalícios)
  const planExhausted = useMemo(() => {
    if (!activeSubscription) return false;
    const rawLimite = (activeSubscription as any).plano?.limite_agendamentos_mes;
    const hasFiniteLimit = typeof rawLimite === "number" && rawLimite > 0;
    return hasFiniteLimit && planUsageCount >= rawLimite;
  }, [activeSubscription, planUsageCount]);

  // Auto-show renewal drawer when plan is exhausted
  const renewalDrawerShownRef = useRef(false);
  useEffect(() => {
    if (planExhausted && dataLoaded && !renewalDrawerShownRef.current) {
      renewalDrawerShownRef.current = true;
      const timer = setTimeout(() => setRenewalDrawerOpen(true), 600);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [planExhausted, dataLoaded]);

  const getTodayLocalDateKey = () => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  };
  const expiredDismissedStorageKey = user?.id ? `dub_expired_view_dismissed_date_${user.id}` : null;

  // A gaveta de assinatura pendente nunca sobe automaticamente — apenas o banner permanece visível.
  // Auto-show expired plan view once per day when subscription is expired
  const expiredViewShownRef = useRef(false);
  useEffect(() => {
    if (expiredSubscription && !pendingSubscription && dataLoaded && !expiredViewShownRef.current) {
      expiredViewShownRef.current = true;
      const todayKey = getTodayLocalDateKey();
      const dismissedDate = expiredDismissedStorageKey
        ? localStorage.getItem(expiredDismissedStorageKey)
        : null;
      if (dismissedDate !== todayKey) {
        setExpiredViewOpen(true);
      }
    }
  }, [expiredSubscription, pendingSubscription, dataLoaded, expiredDismissedStorageKey]);

  const handleCancelSubscription = async () => {
    cancelSubscription(() => {
      invalidateLoyalty();
    });
  };


  // Centralized data error handling
  const { hasError, errors, clearErrors } = useDataError();
  const retryCountRef = useRef(0);

  // ─── Invalidation helpers ───
  const invalidateAppointments = useCallback(() => {
    if (user?.id) queryClient.invalidateQueries({ queryKey: ['cliente', 'appointments', user.id] });
  }, [user?.id, queryClient]);

  const invalidateLoyalty = useCallback(() => {
    if (user?.id) queryClient.invalidateQueries({ queryKey: ['cliente', 'loyalty', user.id, tenantId] });
  }, [user?.id, tenantId, queryClient]);

  const invalidateShop = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['cliente', 'shop', tenantId] });
  }, [tenantId, queryClient]);

  // Show non-blocking toast when data errors occur
  const retryAllLayers = useCallback(() => {
    if (!user) return;
    toast.dismiss("data-error-toast");

    clearErrors();
    retryCountRef.current += 1;

    queryClient.invalidateQueries({ queryKey: ['cliente', 'profile', user.id] });
    queryClient.invalidateQueries({ queryKey: ['cliente', 'appointments', user.id] });
    queryClient.invalidateQueries({ queryKey: ['cliente', 'loyalty', user.id, tenantId] });
    queryClient.invalidateQueries({ queryKey: ['cliente', 'shop', tenantId] });
  }, [user, tenantId, queryClient]);

  useEffect(() => {
    if (hasError) {
      console.warn('[DataError] Camadas com erro:', errors.map(e => `${e.camada}: ${e.mensagem}`));

      if (retryCountRef.current <= 2) {
        toast.error("Alguns dados podem estar desatualizados. Toque para tentar novamente.", {
          id: "data-error-toast",
          duration: 8000,
          action: {
            label: "Tentar novamente",
            onClick: retryAllLayers,
          },
        });
      }
    } else {
      retryCountRef.current = 0;
    }
  }, [hasError]);

  const reviewTriggeredRef = useRef(false);
  const reviewClosedRef = useRef(false);

  const { pendingReviews, refresh: refreshReviews } = usePendingReviews(user?.id || null);

  useNotificationManager(user?.id || null);
  const { cancelarReserva } = useCancelarReservaPendente();

  const REVIEW_INTERVAL = 1;

  const getDismissedIds = (): Set<string> => {
    try {
      const stored = localStorage.getItem("dismissed_review_ids");
      return stored ? new Set(JSON.parse(stored)) : new Set();
    } catch {
      return new Set();
    }
  };

  const dismissReview = (appointmentId: string) => {
    const ids = getDismissedIds();
    ids.add(appointmentId);
    try {
      localStorage.setItem("dismissed_review_ids", JSON.stringify([...ids]));
    } catch { /* ignore */ }
  };

  const eligibleReviews = useMemo(() => {
    const dismissed = getDismissedIds();
    return pendingReviews.filter((r) => !dismissed.has(r.appointmentId));
  }, [pendingReviews]);

  useEffect(() => {
    if (!dataLoaded || reviewTriggeredRef.current || reviewClosedRef.current) return;

    if (eligibleReviews.length >= REVIEW_INTERVAL) {
      reviewTriggeredRef.current = true;
      const pick = eligibleReviews[0]!;
      setReviewModalData({
        appointmentId: pick.appointmentId,
        barberId: pick.barberId,
        barberName: pick.barberName,
        barberPhoto: pick.barberPhoto,
      });
    }
  }, [eligibleReviews, dataLoaded]);





  // Helper: update channel status and derive overall connection state
  const updateChannelStatus = useCallback((channelName: string, connected: boolean) => {
    channelStatusRef.current[channelName] = connected;
    const allConnected = Object.values(channelStatusRef.current).every(Boolean);
    setRealtimeConnected(allConnected);
  }, []);

  // Helper: handle channel subscription status with auto-reconnect
  const handleChannelStatus = useCallback((
    channelName: string,
    status: string,
    reconnectFn: () => void
  ) => {
    if (status === 'SUBSCRIBED') {
      updateChannelStatus(channelName, true);
    }
    if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
      const channelAge = Date.now() - channelsCreatedAtRef.current;
      if (channelAge < 5000) {
        console.log(`[REALTIME] Transient error ignored on ${channelName} (${channelAge}ms after creation)`);
        return;
      }
      updateChannelStatus(channelName, false);
      console.log(`[REALTIME] Refetching data immediately after ${channelName} error`);
      invalidateAppointments();
      invalidateLoyalty();
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = setTimeout(() => {
        reconnectFn();
      }, 30000);
    }
  }, [updateChannelStatus, invalidateAppointments, invalidateLoyalty]);

  // ─── Canais Realtime unificados ───
  useEffect(() => {
    if (!user) return;

    const userId = user.id;

    channelStatusRef.current = {};

    let channels: ReturnType<typeof supabase.channel>[] = [];

    const initializeChannels = () => {
      channels.forEach(ch => supabase.removeChannel(ch));
      channels = [];
      channelsCreatedAtRef.current = Date.now();

      // ─── Canal 1: Agendamentos + Pending Bookings ───
      const channelAgendamentos = supabase
        .channel('canal-agendamentos')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'agendamentos', filter: `user_id=eq.${userId}` },
          (payload) => {
            console.log('Appointment change detected:', payload);

            if (payload.eventType === 'INSERT') {
              invalidateAppointments();
              invalidateLoyalty();
              toast.success("Novo agendamento recebido!");
            } else if (payload.eventType === 'DELETE') {
              // Optimistic local removal
              queryClient.setQueryData(['cliente', 'appointments', userId], (old: any) => {
                if (!old) return old;
                return { ...old, appointments: old.appointments.filter((apt: any) => apt["id"] !== payload.old["id"]) };
              });
              invalidateLoyalty();
            } else if (payload.eventType === 'UPDATE') {
              const newData = payload.new as any;

              if (newData.visivel_para_usuario === false) {
                queryClient.setQueryData(['cliente', 'appointments', userId], (old: any) => {
                  if (!old) return old;
                  return { ...old, appointments: old.appointments.filter((apt: any) => apt.id !== newData.id) };
                });
                return;
              }

              // Optimistic local update
              queryClient.setQueryData(['cliente', 'appointments', userId], (old: any) => {
                if (!old) return old;
                return {
                  ...old,
                  appointments: old.appointments.map((apt: any) =>
                    apt.id === newData.id
                      ? { ...apt, status: newData.status, barbeiro_confirmou: newData.barbeiro_confirmou, cliente_confirmou: newData.cliente_confirmou }
                      : apt
                  ),
                };
              });

              // Then refetch for full server data
              invalidateAppointments();

              if (newData["status"] === 'confirmed' && payload.old["status"] !== 'confirmed') {
                toast.success("✅ Agendamento confirmado pelo barbeiro!");
                invalidateLoyalty();
              } else if (newData.status === 'completed') {
                const completedApt = appointments.find(apt => apt.id === newData.id);
                const serviceName = completedApt?.servico?.nome;

                // Optimistic points increment
                queryClient.setQueryData(['cliente', 'loyalty', userId, tenantId], (old: any) => {
                  if (!old) return old;
                  return { ...old, points: (old.points || 0) + 1 };
                });

                toast.success(
                  serviceName
                    ? `🎉 ${serviceName} concluído! +1 ponto adicionado.`
                    : "🎉 Atendimento concluído! +1 ponto adicionado."
                );

                if (points + 1 >= pontosNecessarios) {
                  setTimeout(() => {
                    toast.success("🎁 Você ganhou um corte grátis! Resgate no programa de fidelidade.");
                  }, 1000);
                }

                invalidateLoyalty();
              } else if (newData.status === 'cancelled_by_admin' || newData.status === 'cancelled_by_user') {
                if (newData.status === 'cancelled_by_admin') {
                  toast.error("❌ Agendamento cancelado pela barbearia");
                }
                invalidateLoyalty();
              }
            }
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'pending_bookings', filter: `user_id=eq.${userId}` },
          () => invalidateAppointments()
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'pagamentos', filter: `user_id=eq.${userId}` },
          () => invalidateAppointments()
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'notificacoes', filter: `user_id=eq.${userId}` },
          () => {
            // Trigger notification bell refresh via query invalidation
            queryClient.invalidateQueries({ queryKey: ['notifications'] });
          }
        )
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'profiles', filter: `id=eq.${userId}` },
          (payload) => {
            const newPref = (payload.new as any)?.barbearia_preferida_id;
            const oldPref = (payload.old as any)?.barbearia_preferida_id;
            // Always refresh profile so header (preferredShop name) updates instantly
            queryClient.invalidateQueries({ queryKey: ['cliente', 'profile', userId] });
            if (newPref !== oldPref) {
              // Tenant changed → refetch shop, loyalty, appointments and assinatura
              invalidateShop();
              invalidateLoyalty();
              invalidateAppointments();
            }
          }
        )
        .subscribe((status) => handleChannelStatus('agendamentos', status, () => {
          initializeChannels();
          queryClient.invalidateQueries({ queryKey: ['cliente', 'profile', userId] });
          invalidateAppointments();
          invalidateLoyalty();
          invalidateShop();
        }));

      // ─── Canal 2: Fidelidade + Assinatura (sync global) ───
      let fidelidadeBuilder = supabase
        .channel('canal-fidelidade')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'assinaturas', filter: `user_id=eq.${userId}` }, (payload) => {
          // Sempre revalida loyalty (que recarrega activeSubscription/pending/expired no dashboard)
          invalidateLoyalty();

          const newStatus = (payload.new as any)?.status;
          const oldStatus = (payload.old as any)?.status;
          const eventType = payload.eventType;

          // Toasts contextuais — apenas visuais, sem som
          if (eventType === 'INSERT' && newStatus === 'active') {
            toast.success('Plano carregado 🎉');
          } else if (eventType === 'UPDATE') {
            if (oldStatus === 'pending_renewal' && newStatus === 'active') {
              toast.success('Plano renovado 🎉');
            } else if (newStatus === 'cancelled' && oldStatus !== 'cancelled') {
              toast.error('Seu plano foi cancelado');
            } else if (newStatus === 'active' && oldStatus !== 'active') {
              toast.success('Plano ativado 🎉');
            }
          }
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'pontos', filter: `user_id=eq.${userId}` }, () => {
          invalidateLoyalty();
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'resgates', filter: `user_id=eq.${userId}` }, () => {
          invalidateLoyalty();
        });

      if (tenantId) {
        fidelidadeBuilder = fidelidadeBuilder
          .on('postgres_changes', { event: '*', schema: 'public', table: 'promocoes', filter: `tenant_id=eq.${tenantId}` }, () => {
            invalidateLoyalty();
          })
          .on('postgres_changes', { event: '*', schema: 'public', table: 'planos', filter: `tenant_id=eq.${tenantId}` }, () => {
            invalidateLoyalty();
          });
      }

      const channelFidelidade = fidelidadeBuilder
        .subscribe((status) => handleChannelStatus('fidelidade', status, initializeChannels));

      channels = [channelAgendamentos, channelFidelidade];
    };

    initializeChannels();

    return () => {
      channels.forEach(ch => supabase.removeChannel(ch));
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
    };
  }, [user, profile?.barbearia_preferida_id, handleChannelStatus, invalidateAppointments, invalidateLoyalty]);

  // ─── Refetch ao retornar ao app (visibilitychange) ───
  useEffect(() => {
    if (!user) return;

    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;

      // Invalidate stale queries — TanStack Query handles staleness automatically
      invalidateAppointments();
      invalidateLoyalty();
      invalidateShop();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [user, invalidateAppointments, invalidateLoyalty, invalidateShop]);

  // Redireciona apenas quando a sessão foi confirmada como ausente.
  useEffect(() => {
    if (hydrated && verified && !user) navigate("/auth");
  }, [hydrated, verified, user, navigate]);



  const handleLogout = async () => {
    await supabase.auth.signOut();
    toast.success("Logout realizado");
    navigate("/auth");
  };

  const handleResumePayment = (bookingId: string) => {
    const booking = pendingBookings.find((b: any) => b.id === bookingId);

    if (booking?.pix_qr_code && booking?.pix_payload && booking?.expires_at) {
      const expiresAt = new Date(booking.expires_at).getTime();
      const now = Date.now();

      if (expiresAt > now) {
        const pixCheckoutData = {
          pixQrCode: booking.pix_qr_code,
          pixPayload: booking.pix_payload,
          pendingBookingId: booking.id,
          asaasPaymentId: booking.asaas_payment_id || "",
          expiresAt: booking.expires_at,
          value: booking.preco,
          serviceName: booking.servico?.nome || "Serviço",
          barberName: "",
          bookingDate: booking.data ? new Date(`${booking.data}T12:00:00`).toLocaleDateString("pt-BR") : "",
          bookingTime: booking.hora || "",
        };
        sessionStorage.setItem("pix_checkout_data", JSON.stringify(pixCheckoutData));
        navigate("/cliente/pix-checkout");
        return;
      }
    }

    const resumeData = {
      pendingBookingId: booking?.id || bookingId,
      barberId: booking?.barbeiro_id || "",
      servicoId: booking?.servico_id || "",
      serviceName: booking?.servico?.nome || "",
      date: booking?.data || "",
      time: booking?.hora || "",
      price: booking?.preco || 0,
    };
    sessionStorage.setItem("resumeToPaymentStep", JSON.stringify(resumeData));
    navigate("/cliente/agendar");
  };

  const handleCancelPendingBooking = (bookingId: string) => {
    const booking = pendingBookings.find((b: any) => b.id === bookingId);
    cancelarReserva({
      bookingId,
      asaasPaymentId: booking?.asaas_payment_id || null,
    });
  };

  const handleConfirmAppointment = async (appointmentId: string) => {
    const { error } = await supabase
      .from("agendamentos")
      .update({ cliente_confirmou: true } as any)
      .eq("id", appointmentId);

    if (error) {
      toast.error("Erro ao confirmar atendimento");
      return;
    }

    const { data: appointmentRow } = await supabase
      .from("agendamentos")
      .select("barbeiro_confirmou, ponto_liberado")
      .eq("id", appointmentId)
      .single();

    const barberConfirmed = (appointmentRow as any)?.barbeiro_confirmou;
    const pointReleased = (appointmentRow as any)?.ponto_liberado;

    if (barberConfirmed && !pointReleased) {
      const { error: pointError } = await supabase
        .from("agendamentos")
        .update({
          ponto_liberado: true,
          status: 'completed' as any
        } as any)
        .eq("id", appointmentId);

      if (!pointError) {
        toast.success("🎉 Atendimento confirmado! 1 ponto adicionado ao seu programa de fidelidade.");
        invalidateAppointments();
        invalidateLoyalty();
      }
    } else {
      toast.success("✅ Aguardando confirmação do barbeiro");
    }
  };

  return (
    <div className="flex flex-col h-full bg-white relative overflow-hidden">
      {/* Detalhe sutil de pincelada vermelha no canto superior direito da HOME */}
      <svg
        aria-hidden="true"
        viewBox="0 0 120 72"
        className="absolute top-0 right-0 w-28 h-16 text-[#C81E1E] pointer-events-none select-none z-0"
        fill="none"
      >
        <path
          d="M52 -4C74 2 98 14 126 6L126 32C102 36 80 20 52 -4Z"
          fill="currentColor"
          opacity="0.14"
        />
        <path
          d="M78 36C96 30 110 20 124 8L124 22C112 31 98 38 78 36Z"
          fill="currentColor"
          opacity="0.88"
        />
      </svg>

      {/* Scrollable Content */}
      <div className="flex-1 min-h-0 relative z-10">
        <div
          className="absolute top-0 left-0 right-0 h-3 z-10 pointer-events-none"
          style={{ background: "linear-gradient(to bottom, #FFFFFF, transparent)" }}
        />

        <div className="h-full overflow-y-auto overscroll-contain touch-pan-y scrollbar-hide [webkit-overflow-scrolling:touch]">
          <div className="px-5 pt-[max(calc(env(safe-area-inset-top,0px)+0.75rem),1.25rem)] pb-36">

            {/* Header */}
            <div className="mb-4">
              <ClientHeader
                profileName={profile?.nome}
                email={user?.email}
                userId={user?.id}
                realtimeConnected={realtimeConnected}
                shopName={preferredShop?.nome}
              />
            </div>

            {/* Onboarding only if no shop is selected */}
            {!profileLoading && !!user && profileQueryData !== undefined && (
              !preferredShop && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mb-5 rounded-2xl border border-primary/20 bg-primary/5 p-5"
                >
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                      <Scissors className="w-5 h-5 text-primary" />
                    </div>
                    <div>
                      <p className="font-semibold text-sm text-foreground">
                        Escolha sua barbearia
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Para agendar, selecione onde você quer se cuidar
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={() => navigate('/escolher-barbearia')}
                    className="w-full flex items-center gap-3 rounded-xl bg-primary text-primary-foreground py-3 px-4 mb-2 active:opacity-80 transition-opacity"
                  >
                    <MapPin className="w-4 h-4" />
                    <span className="text-sm font-medium">Usar minha localização</span>
                  </button>

                  <button
                    onClick={() => navigate('/escolher-barbearia?mode=search')}
                    className="w-full flex items-center gap-3 rounded-xl border border-border py-3 px-4 active:opacity-80 transition-opacity"
                  >
                    <Search className="w-4 h-4 text-muted-foreground" />
                    <span className="text-sm text-muted-foreground">Buscar por nome ou endereço</span>
                  </button>
                </motion.div>
              )
            )}

            {/* Banner principal de agendamento */}
            <div className="mb-5">
              <ScheduleButton onClick={() => {
                if (expiredSubscription || pendingSubscription) {
                  setExpiredViewOpen(true);
                  return;
                }
                if (!preferredShop) {
                  navigate('/escolher-barbearia');
                  return;
                }
                navigate("/cliente/agendar");
              }} />
            </div>

            {/* Seção "Sua experiência na DUB": Fidelidade e Planos disponíveis */}
            {(loyaltyLoading ||
              !!pendingSubscription ||
              !!activeSubscription ||
              !!expiredSubscription ||
              (!!preferredShop && (loyaltyEnabled || plansEnabled || appAds.length > 0))) && (
                <section aria-label="Sua experiência na DUB" className="mb-5">
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="text-[18px] font-bold text-[#111113] tracking-[-0.02em] font-display">
                      Sua experiência na DUB
                    </h2>
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 26 20"
                      className="w-5 h-4 text-[#111113] shrink-0"
                      fill="none"
                    >
                      <path d="M5 12L9 4M12 13L18 7M14 17L23 14" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />
                    </svg>
                  </div>

                  {loyaltyLoading ? (
                    <div className="rounded-[20px] h-[116px] bg-muted/10 animate-pulse" />
                  ) : (
                    <div className="space-y-3">
                      <AnimatePresence mode="wait">
                        {/* Banner de Assinatura Pendente (sempre que existir) */}
                        {pendingSubscription && (
                          <motion.div
                            key="pending-sub"
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            whileTap={{ scale: 0.98 }}
                            onClick={() => setExpiredViewOpen(true)}
                            className="bg-primary/10 border border-primary/20 rounded-2xl p-4 cursor-pointer relative overflow-hidden group shadow-sm"
                          >
                            <div className="flex items-center gap-3 relative z-10">
                              <div className="flex-shrink-0">
                                <Clock className="w-6 h-6 text-primary" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-[13px] font-bold text-foreground">
                                  Assinatura em andamento
                                </p>
                                <p className="text-[11px] text-muted-foreground line-clamp-1">
                                  {pendingSubscription.status === 'pending_renewal'
                                    ? `Renovação pendente: ${(pendingSubscription as any).plano?.nome}`
                                    : `Toque para finalizar seu plano ${(pendingSubscription as any).plano?.nome}`
                                  }
                                </p>
                              </div>
                              <ChevronRight className="w-4 h-4 text-muted-foreground/50 group-hover:translate-x-0.5 transition-transform" />
                            </div>
                          </motion.div>
                        )}

                        {/* Plano Ativo / Expirado / Fidelidade & Planos disponíveis */}
                        {activeSubscription && (!pendingSubscription || pendingSubscription.status === 'pending_renewal') ? (
                          <div key="active-sub-group" className="space-y-3">
                            {/* Clientes com plano ativo não exibem o Programa de Fidelidade */}
                            <PlanTrackerCard
                              planName={(activeSubscription as any).plano?.nome || "Meu Plano"}
                              usedAppointments={planUsageCount}
                              totalAppointments={(activeSubscription as any).plano?.limite_agendamentos_mes ?? null}
                              nextBillingDate={activeSubscription.next_billing_date || ""}
                              paymentMethod={activeSubscription.payment_method}
                              onViewDetails={() => navigate("/cliente/assinar")}
                              assinaturaId={activeSubscription.id}
                              planoPreco={(activeSubscription as any).plano?.preco_mensal}
                              servicoNome={(activeSubscription as any).plano?.servico?.nome}
                              planDescription={(activeSubscription as any).plano?.descricao}
                              diasRestantes={activeSubscription.ciclo_fim ? Math.max(0, Math.ceil((new Date(activeSubscription.ciclo_fim + "T00:00:00").getTime() - Date.now()) / 86400000)) : undefined}
                              userId={user?.id}
                              cashPending={activeSubscription.payment_method === 'cash' && activeSubscription.cash_payment_confirmed === false}
                              onRenovado={() => {
                                queryClient.invalidateQueries({ queryKey: ['cliente', 'loyalty', user?.id] });
                                queryClient.invalidateQueries({ queryKey: ['cliente', 'appointments', user?.id] });
                              }}
                            />
                          </div>
                        ) : !pendingSubscription && expiredSubscription ? (
                          <div key="expired-sub-group" className="space-y-3">
                            {loyaltyEnabled && (
                              <LoyaltyCard
                                points={points}
                                redemptions={redemptions}
                                pontosNecessarios={pontosNecessarios}
                                onViewDetails={() => setPointsModalOpen(true)}
                              />
                            )}
                            <PlanExpiredBanner
                              planName={(expiredSubscription as any).plano?.nome || "Plano"}
                              onRenew={() => setExpiredViewOpen(true)}
                            />
                          </div>
                        ) : (
                          <div key="loyalty-and-plans-group" className="space-y-3">
                            {loyaltyEnabled && (
                              <LoyaltyCard
                                points={points}
                                redemptions={redemptions}
                                pontosNecessarios={pontosNecessarios}
                                onViewDetails={() => setPointsModalOpen(true)}
                              />
                            )}
                            {plansEnabled && !pendingSubscription && (
                              <HomePlansCard
                                planName={lowestActivePlan?.nome}
                                minPrice={lowestActivePlan?.preco_mensal}
                                limitAppointments={lowestActivePlan?.limite_agendamentos_mes}
                                plansCount={plansCount}
                                onPress={() => navigate("/cliente/assinar")}
                              />
                            )}
                            {appAds.length > 0 && (
                              <HomeAdRotator key="app-ads" ads={appAds} />
                            )}
                          </div>
                        )}
                      </AnimatePresence>
                    </div>
                  )}
                </section>
              )}

            {/* Pending Bookings */}
            <AnimatePresence>
              {pendingBookings.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="mb-5"
                >
                  <p className="text-[8px] font-semibold text-muted-foreground/30 uppercase tracking-[0.2em] mb-2.5">
                    Pagamentos Pendentes
                  </p>
                  <div className="space-y-3">
                    {pendingBookings.map((booking: any) => (
                      <PendingPaymentCard
                        key={booking.id}
                        booking={booking}
                        onResumePayment={handleResumePayment}
                        onCancel={handleCancelPendingBooking}
                      />
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Dívida de Cancelamento Pendente */}
            {hasDebt && pendingDebt && (
              <AnimatePresence>
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 10 }}
                  className="mb-4"
                >
                  <div className="rounded-[24px] overflow-hidden bg-amber-50 border border-amber-200/60 shadow-[0_4px_20px_rgba(0,0,0,0.05)]">
                    <div className="p-4 sm:p-5">
                      <div className="flex items-start gap-3">
                        <AlertTriangle className="w-5 h-5 text-amber-600 mt-0.5 shrink-0" />
                        <div className="flex-1">
                          <p className="text-[10px] font-semibold text-amber-600 uppercase tracking-[0.2em] mb-1">
                            Pendência Financeira
                          </p>
                          <h3 className="font-medium text-neutral-900 text-[15px] leading-snug mb-2">
                            Taxa de cancelamento pendente de R$ {Number(pendingDebt.valor_total || 0).toFixed(2).replace('.', ',')}
                          </h3>
                          <p className="text-[12px] text-neutral-600 mb-3">
                            Você possui uma taxa de cancelamento não paga. Quite este valor para continuar agendando serviços.
                          </p>
                          <button
                            onClick={() => {
                              navigate('/cliente/carteira');
                            }}
                            className="w-full py-2 px-4 rounded-xl bg-amber-600 text-white text-sm font-medium hover:bg-amber-700 transition-all"
                          >
                            Pagar Agora
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </motion.div>
              </AnimatePresence>
            )}

            {/* Pending Review Banners */}
            {eligibleReviews.length > 0 && (
              <div className="space-y-2.5 mb-4">
                {eligibleReviews.slice(0, 2).map((review) => (
                  <PendingReviewBanner
                    key={review.appointmentId}
                    barberName={review.barberName}
                    barberPhoto={review.barberPhoto}
                    serviceName={review.serviceName}
                    date={review.data}
                    onReview={() => {
                      setReviewModalData({
                        appointmentId: review.appointmentId,
                        barberId: review.barberId,
                        barberName: review.barberName,
                        barberPhoto: review.barberPhoto,
                      });
                    }}
                  />
                ))}
              </div>
            )}

            {/* Appointments Section */}
            <div>
              {/* Recent Cancellation Banners */}
              <AnimatePresence>
                {recentCancellations.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="space-y-3 mb-4"
                  >
                    {recentCancellations.map(apt => {
                      const reason = apt.observacoes?.replace("Cancelado em massa: ", "") || "Não informado";
                      return (
                        <CancelledAppointmentBanner
                          key={apt.id}
                          reason={reason}
                          serviceName={apt.servico?.nome || "Serviço"}
                          date={apt.data}
                          time={apt.hora}
                        />
                      );
                    })}
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="flex items-start justify-between mb-3">
                <div>
                  <h2 className="text-[18px] font-bold text-[#111113] tracking-[-0.02em] font-display leading-tight">
                    Meus agendamentos
                  </h2>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 116 6"
                    className="w-[106px] h-[5px] mt-0.5 text-[#C81E1E]"
                    fill="none"
                  >
                    <path
                      d="M2 4C34 2 76 1.5 114 3"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>

                {preferredShop && (
                  <button
                    type="button"
                    onClick={() => navigate("/cliente/historico")}
                    className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-neutral-800 hover:text-[#111113] active:opacity-70 transition-all cursor-pointer pt-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 rounded-md"
                  >
                    <span>Ver todos</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              {appointments.length === 0 && pendingBookings.length === 0 ? (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1 }}
                  className="relative rounded-[22px] border border-neutral-200/80 bg-[#F3F4F6] px-5 py-6 text-center overflow-hidden shadow-[0_1px_4px_rgba(0,0,0,0.03)]"
                >
                  {/* Risquinhos sutis à esquerda */}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 28"
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-6 text-neutral-300 pointer-events-none"
                    fill="none"
                  >
                    <path d="M4 5L14 9M3 14H15M4 23L14 19" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                  </svg>
                  {/* Acento gráfico vermelho inferior direito */}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 56 26"
                    className="absolute right-0 bottom-0 w-12 h-6 text-[#C81E1E] pointer-events-none"
                    fill="none"
                  >
                    <path d="M56 26L8 26C24 18 40 9 56 0V26Z" fill="currentColor" />
                  </svg>

                  <div className="w-9 h-9 mx-auto mb-2.5 flex items-center justify-center">
                    <Calendar className="w-7 h-7 text-neutral-500" strokeWidth={1.7} aria-hidden="true" />
                  </div>
                  <p className="text-[14px] text-[#111113] font-bold tracking-tight font-display">
                    Nenhum agendamento por enquanto
                  </p>
                  <p className="text-[12px] text-neutral-500 mt-0.5 leading-snug">
                    Seus próximos horários aparecerão aqui.
                  </p>
                </motion.div>
              ) : (
                <div className="space-y-3">
                  {appointments.map((apt, index) => (
                    <AppointmentCardPremium
                      key={apt.id}
                      appointment={apt}
                      onCancel={() => invalidateAppointments()}
                      onConfirm={handleConfirmAppointment}
                      userId={user?.id}
                      payments={payments}
                      index={index}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>


      {/* My Plans Sheet */}
      <MyPlansSheet
        open={plansSheetOpen}
        onOpenChange={setPlansSheetOpen}
        userId={user?.id}
        onSubscriptionChanged={() => invalidateLoyalty()}
      />

      {/* Subscribe Plan Sheet */}
      <SubscribePlanSheet
        open={subscribeSheetOpen}
        onOpenChange={setSubscribeSheetOpen}
        userId={user?.id}
      />

      {/* Points Detail Modal */}
      {loyaltyEnabled && (
        <PointsDetailModal
          open={pointsModalOpen}
          onOpenChange={setPointsModalOpen}
          points={points}
          completedAppointments={completedAppointments}
          redemptions={redemptions}
          pontosNecessarios={pontosNecessarios}
        />
      )}

      {/* Wallet Sheet */}
      <WalletSheet
        open={walletSheetOpen}
        onOpenChange={setWalletSheetOpen}
        userId={user?.id}
      />

      {/* Announcement Dialog */}
      <AnnouncementDialog />

      {/* Aviso de reajuste de valores */}



      {/* Modal de Avaliação */}
      <BarberReviewModal
        open={!!reviewModalData}
        onOpenChange={(open) => {
          if (!open) {
            reviewClosedRef.current = true;
            if (reviewModalData) {
              dismissReview(reviewModalData.appointmentId);
            }
            setReviewModalData(null);
          }
        }}
        appointmentId={reviewModalData?.appointmentId || ""}
        barberId={reviewModalData?.barberId || ""}
        barberName={reviewModalData?.barberName || ""}
        barberPhoto={reviewModalData?.barberPhoto || null}
        userId={user?.id || ""}
        userName={profile?.nome || "Cliente"}
        onSuccess={() => {
          reviewClosedRef.current = true;
          if (reviewModalData) {
            dismissReview(reviewModalData.appointmentId);
          }
          refreshReviews();
        }}
      />

      {/* Plan Expired View — tela de renovação para assinatura expirada ou pendente */}
      {(expiredSubscription || pendingSubscription) && (
        <PlanExpiredView
          open={expiredViewOpen}
          onOpenChange={(isOpen) => {
            setExpiredViewOpen(isOpen);
            if (!isOpen && expiredDismissedStorageKey) {
              localStorage.setItem(expiredDismissedStorageKey, getTodayLocalDateKey());
            }
          }}
          planName={
            (expiredSubscription as any)?.plano?.nome ||
            (pendingSubscription as any)?.plano?.nome ||
            "Plano"
          }
          planPrice={
            (expiredSubscription as any)?.plano?.preco_mensal ??
            (pendingSubscription as any)?.plano?.preco_mensal
          }
          serviceName={
            (expiredSubscription as any)?.plano?.servico?.nome ??
            (pendingSubscription as any)?.plano?.servico?.nome
          }
          planDescription={
            (expiredSubscription as any)?.plano?.descricao ??
            (pendingSubscription as any)?.plano?.descricao
          }
          planBenefits={
            (expiredSubscription as any)?.plano?.beneficios_json ??
            (pendingSubscription as any)?.plano?.beneficios_json
          }
          planLimitAppointments={
            (expiredSubscription as any)?.plano?.limite_agendamentos_mes ??
            (pendingSubscription as any)?.plano?.limite_agendamentos_mes
          }
        />
      )}

      {/* Plan Expired View — Booksy-inspired renewal screen (replaces PlanRenewalDrawer "RESUMO DA RENOVAÇÃO") */}
      {activeSubscription && (
        <PlanExpiredView
          open={renewalDrawerOpen}
          onOpenChange={setRenewalDrawerOpen}
          planName={(activeSubscription as any)?.plano?.nome || "Meu Plano"}
          planPrice={(activeSubscription as any)?.plano?.preco_mensal}
          serviceName={(activeSubscription as any)?.plano?.servico?.nome}
          planDescription={(activeSubscription as any)?.plano?.descricao}
          planBenefits={(activeSubscription as any)?.plano?.beneficios_json}
          planLimitAppointments={(activeSubscription as any)?.plano?.limite_agendamentos_mes}
        />
      )}

    </div>
  );
};

export default Cliente;
