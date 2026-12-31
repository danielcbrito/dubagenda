import { denyRequest } from '../_shared/request-security.ts';
import { trustedReturnOrigin } from '../_shared/security-policy.ts';
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.95.3";

import { corsHeaders } from 'npm:@supabase/supabase-js@2.95.3/cors';

/**
 * Mapeamento dinâmico: busca stripe_price_id direto do banco de dados.
 * Para adicionar novos planos, basta preencher a coluna stripe_price_id na tabela planos.
 */

/**
 * Converte HH:MM para minutos totais
 */
function timeToMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

/**
 * Verifica disponibilidade do horário
 */
async function checkTimeSlotAvailability(
  supabase: any,
  data: string,
  hora: string,
  duracao: number,
  excludeAppointmentId?: string,
  barbeiro_id?: string | null
): Promise<{ available: boolean; message: string }> {
  const startTimeInMinutes = timeToMinutes(hora);
  const endTimeInMinutes = startTimeInMinutes + duracao;

  const appointmentDate = new Date(data + "T12:00:00");
  const dayOfWeek = appointmentDate.getDay();

  let tenantId: string | null = null;
  if (barbeiro_id) {
    const { data: barberScope } = await supabase
      .from("barbeiros")
      .select("tenant_id")
      .eq("id", barbeiro_id)
      .maybeSingle();
    tenantId = barberScope?.tenant_id ?? null;
  }

  let storeConfig: any = null;
  if (tenantId) {
    const { data: unitConfig } = await supabase
      .from("configuracoes_horario_unidade")
      .select("*")
      .eq("tenant_id", tenantId)
      .eq("dia_semana", dayOfWeek)
      .order("unidade_id", { nullsFirst: false })
      .limit(1)
      .maybeSingle();
    if (unitConfig) storeConfig = unitConfig;
  }
  if (!storeConfig) {
    const { data: globalConfig } = await supabase
      .from("configuracoes_horario")
      .select("*")
      .eq("dia_semana", dayOfWeek)
      .maybeSingle();
    if (globalConfig) storeConfig = globalConfig;
  }

  if (storeConfig && storeConfig.aberto === false) {
    return { available: false, message: "A barbearia não funciona neste dia." };
  }

  let config: any = null;
  if (barbeiro_id) {
    const { data: barbeiroConfig } = await supabase
      .from("configuracoes_horario_barbeiro")
      .select("*")
      .eq("barbeiro_id", barbeiro_id)
      .eq("dia_semana", dayOfWeek)
      .maybeSingle();
    if (barbeiroConfig) {
      if (barbeiroConfig.aberto === false) {
        return { available: false, message: "O profissional não atende neste dia." };
      }
      config = barbeiroConfig;
    }
  }

  if (!config && storeConfig) {
    config = storeConfig;
  }

  if (!config) {
    config = {
      aberto: dayOfWeek !== 0,
      hora_abertura: "09:00",
      hora_fechamento: "21:00",
      hora_almoco_inicio: "13:00",
      hora_almoco_fim: "14:00",
      delay_entre_servicos: 10,
    };
  }

  if (!config.aberto) {
    return { available: false, message: "A barbearia não funciona neste dia." };
  }

  const OPEN = timeToMinutes(config.hora_abertura);
  const CLOSE = timeToMinutes(config.hora_fechamento);
  if (startTimeInMinutes < OPEN || endTimeInMinutes > CLOSE) {
    return { available: false, message: `Horário fora do expediente.` };
  }

  const LUNCH_S = config.hora_almoco_inicio ? timeToMinutes(config.hora_almoco_inicio) : null;
  const LUNCH_E = config.hora_almoco_fim ? timeToMinutes(config.hora_almoco_fim) : null;
  if (LUNCH_S !== null && LUNCH_E !== null) {
    if (
      (startTimeInMinutes >= LUNCH_S && startTimeInMinutes < LUNCH_E) ||
      (endTimeInMinutes > LUNCH_S && endTimeInMinutes <= LUNCH_E) ||
      (startTimeInMinutes < LUNCH_S && endTimeInMinutes > LUNCH_E)
    ) {
      return { available: false, message: "Horário de almoço." };
    }
  }

  // Sem intervalo entre serviços
  const DELAY = 0;

  let query = supabase
    .from("agendamentos")
    .select("id, hora, duracao, status")
    .eq("data", data)
    .in("status", ["pending", "confirmed", "completed"]);
  if (barbeiro_id) query = query.eq("barbeiro_id", barbeiro_id);
  if (excludeAppointmentId) query = query.neq("id", excludeAppointmentId);

  const { data: existing } = await query;
  for (const apt of existing || []) {
    const aptStart = timeToMinutes(apt.hora);
    const aptEndWithDelay = aptStart + apt.duracao + DELAY;
    if (startTimeInMinutes < aptEndWithDelay && endTimeInMinutes > aptStart) {
      return { available: false, message: "Horário indisponível." };
    }
  }

  const { data: pending } = await supabase
    .from("pending_bookings")
    .select("id, hora, duracao")
    .eq("data", data)
    .gt("expires_at", new Date().toISOString());

  for (const pb of pending || []) {
    const pbStart = timeToMinutes(pb.hora);
    const pbEndWithDelay = pbStart + pb.duracao + DELAY;
    if (startTimeInMinutes < pbEndWithDelay && endTimeInMinutes > pbStart) {
      return { available: false, message: "Horário temporariamente reservado." };
    }
  }

  return { available: true, message: "Disponível" };
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? ""
    );

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    const authHeader = req.headers.get("Authorization")!;
    const token = authHeader.replace("Bearer ", "");
    const { data } = await supabaseClient.auth.getUser(token);
    const user = data.user;
    if (!user?.email) throw new Error("Usuário não autenticado");

    const body = await req.json();
    const origin = trustedReturnOrigin();

    const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") || "", {
      apiVersion: "2025-08-27.basil",
    });

    // Buscar ou reusar customer do Stripe
    const customers = await stripe.customers.list({ email: user.email, limit: 1 });
    let customerId: string | undefined;
    if (customers.data.length > 0) {
      customerId = customers.data[0].id;
    }

    // ========== SUBSCRIPTION CHECKOUT ==========
    if (body.planoId) {
      // Buscar stripe_price_id dinamicamente do banco de dados
      const { data: plano, error: planoError } = await supabaseAdmin
        .from("planos")
        .select("stripe_price_id")
        .eq("id", body.planoId)
        .single();

      if (planoError || !plano) throw new Error("Plano não encontrado");
      if (!plano.stripe_price_id) throw new Error("Este plano não possui um stripe_price_id configurado. Preencha na tabela planos.");

      const stripePriceId = plano.stripe_price_id;

      const session = await stripe.checkout.sessions.create({
        customer: customerId,
        customer_email: customerId ? undefined : user.email,
        line_items: [{ price: stripePriceId, quantity: 1 }],
        mode: "subscription",
        metadata: {
          type: "subscription",
          plan_id: body.planoId,
          user_id: user.id,
        },
        success_url: `${origin}/cliente?stripe_success=subscription&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/cliente/assinar`,
      });

      console.log("[create-checkout] Subscription session:", session.id);
      return new Response(
        JSON.stringify({ url: session.url }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 }
      );
    }

    // ========== BOOKING CHECKOUT (PIX/CARD) ==========
    if (body.bookingData) {
      const { bookingData, paymentMethod, rescheduleFromId } = body;

      const { data: barber } = await supabaseAdmin.from('barbeiros').select('tenant_id')
        .eq('id', bookingData.barbeiro_id).eq('ativo', true).is('deleted_at', null).maybeSingle();
      if (!barber?.tenant_id) return denyRequest(400, 'Profissional indisponível');
      const { data: service } = await supabaseAdmin.from('servicos').select('preco, duracao, nome')
        .eq('id', bookingData.servico_id).eq('tenant_id', barber.tenant_id).eq('ativo', true).maybeSingle();
      if (!service || !Number.isFinite(Number(service.preco)) || Number(service.preco) <= 0) return denyRequest(400, 'Serviço indisponível');
      bookingData.preco = Number(service.preco);
      bookingData.serviceName = service.nome;
      if (rescheduleFromId) {
        const { data: original } = await supabaseAdmin.from('agendamentos').select('id')
          .eq('id', rescheduleFromId).eq('user_id', user.id).maybeSingle();
        if (!original) return denyRequest();
      }

      // Verificar disponibilidade antes de criar pending
      const avail = await checkTimeSlotAvailability(
        supabaseAdmin,
        bookingData.data,
        bookingData.hora,
        bookingData.duracao,
        rescheduleFromId,
        bookingData.barbeiro_id
      );

      if (!avail.available) {
        return new Response(
          JSON.stringify({ error: avail.message, code: "TIME_SLOT_UNAVAILABLE" }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 409 }
        );
      }

      // Criar pending_booking para reservar o horário
      const expiresAt = new Date();
      expiresAt.setMinutes(expiresAt.getMinutes() + 30);

      const { data: pendingBooking, error: pbError } = await supabaseAdmin
        .from("pending_bookings")
        .insert({
          user_id: user.id,
          servico_id: bookingData.servico_id,
          barbeiro_id: bookingData.barbeiro_id,
          data: bookingData.data,
          hora: bookingData.hora,
          duracao: bookingData.duracao,
          preco: bookingData.preco,
          observacoes: bookingData.observacoes || null,
          payment_method: paymentMethod || "card",
          expires_at: expiresAt.toISOString(),
        })
        .select()
        .single();

      if (pbError) {
        console.error("[create-checkout] Error creating pending booking:", pbError);
        throw new Error("Erro ao reservar horário");
      }

      // Configurar métodos de pagamento baseado na escolha do cliente
      // PIX precisa estar ativado no Stripe Dashboard
      const checkoutParams: any = {
        customer: customerId,
        customer_email: customerId ? undefined : user.email,
        line_items: [
          {
            price_data: {
              currency: "brl",
              product_data: {
                name: `Agendamento - ${bookingData.serviceName || "Serviço"}`,
                description: `${bookingData.data} às ${bookingData.hora}`,
              },
              unit_amount: Math.round(bookingData.preco * 100),
            },
            quantity: 1,
          },
        ],
        mode: "payment",
        metadata: {
          type: "booking",
          pending_booking_id: pendingBooking.id,
          reschedule_from_id: rescheduleFromId || "",
          user_id: user.id,
        },
        success_url: `${origin}/cliente/agendar?stripe_success=booking&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/cliente/agendar?stripe_cancelled=true`,
        expires_at: Math.floor(expiresAt.getTime() / 1000),
      };

      // Direcionar para o método correto conforme escolha do cliente
      if (paymentMethod === "pix") {
        checkoutParams.payment_method_types = ["pix"];
      } else if (paymentMethod === "card") {
        checkoutParams.payment_method_types = ["card"];
      }
      // Se nenhum especificado, Stripe usa os métodos do dashboard

      let session;
      try {
        session = await stripe.checkout.sessions.create(checkoutParams);
      } catch (stripeErr: any) {
        // Se PIX não está ativado, informar o usuário
        if (stripeErr.message?.includes("pix")) {
          // Limpar pending booking
          await supabaseAdmin.from("pending_bookings").delete().eq("id", pendingBooking.id);
          return new Response(
            JSON.stringify({ 
              error: "PIX não está disponível no momento. Por favor, escolha Cartão ou Pagar na Barbearia.",
              code: "PIX_UNAVAILABLE"
            }),
            { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 400 }
          );
        }
        throw stripeErr;
      }

      console.log("[create-checkout] Booking session:", session.id, "method:", paymentMethod);

      return new Response(
        JSON.stringify({ url: session.url, pendingBookingId: pendingBooking.id }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 }
      );
    }

    throw new Error("Dados inválidos: envie planoId ou bookingData");
  } catch (error) {
    console.error("[create-checkout] Error:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Erro desconhecido" }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 500 }
    );
  }
});
