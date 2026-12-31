-- =====================================================================
-- 1. Auxiliares de autorização
-- =====================================================================
CREATE OR REPLACE FUNCTION public.is_trusted_caller()
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path TO 'public'
AS $$
  SELECT COALESCE(NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') = 'service_role'
      OR (NULLIF(current_setting('request.jwt.claims', true), '') IS NULL AND session_user <> 'authenticator');
$$;

CREATE OR REPLACE FUNCTION public.caller_staff_tenant_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT b.tenant_id FROM public.barbeiros b
   WHERE b.user_id = auth.uid() AND b.ativo = true AND b.deleted_at IS NULL AND b.tenant_id IS NOT NULL
  UNION
  SELECT t.id FROM public.tenants t WHERE t.owner_user_id = auth.uid()
  UNION
  SELECT tm.tenant_id FROM public.tenant_members tm WHERE tm.user_id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.is_staff_of_barber(_barbeiro_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.barbeiros b
    WHERE b.id = _barbeiro_id
      AND (b.user_id = auth.uid()
           OR (b.tenant_id IS NOT NULL AND b.tenant_id IN (SELECT public.caller_staff_tenant_ids())))
  );
$$;

CREATE OR REPLACE FUNCTION public.is_staff_for_client(_cliente_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT auth.uid() IS NOT NULL AND (
    public.has_role(auth.uid(), 'admin'::public.app_role)
    OR public.has_role(auth.uid(), 'ti'::public.app_role)
    OR EXISTS (
      SELECT 1 FROM public.agendamentos a
      JOIN public.barbeiros b ON b.id = a.barbeiro_id
      WHERE a.user_id = _cliente_id
        AND (b.user_id = auth.uid() OR b.tenant_id IN (SELECT public.caller_staff_tenant_ids()))
    )
    OR EXISTS (
      SELECT 1 FROM public.tenant_clientes tc
      WHERE tc.user_id = _cliente_id AND tc.tenant_id IN (SELECT public.caller_staff_tenant_ids())
    )
    OR EXISTS (
      SELECT 1 FROM public.informacoes_empresa ie
      WHERE ie.categoria = 'debitos_cliente'
        AND ie.chave = 'debito_cancelamento_' || _cliente_id::text
        AND ie.tenant_id IN (SELECT public.caller_staff_tenant_ids())
    )
  );
$$;

REVOKE ALL ON FUNCTION public.caller_staff_tenant_ids() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_staff_of_barber(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_staff_for_client(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.caller_staff_tenant_ids() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_staff_of_barber(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_staff_for_client(uuid) TO authenticated, service_role;

-- =====================================================================
-- 2. Senhas de uso único para chamadas internas (agendador e gatilhos -> serviços)
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.internal_call_tokens (
  token uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purpose text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.internal_call_tokens FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.internal_call_tokens TO service_role;
ALTER TABLE public.internal_call_tokens ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role manages internal call tokens" ON public.internal_call_tokens;
CREATE POLICY "Service role manages internal call tokens" ON public.internal_call_tokens
  FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE INDEX IF NOT EXISTS internal_call_tokens_created_at_idx ON public.internal_call_tokens (created_at);

CREATE OR REPLACE FUNCTION public.issue_internal_call_token(p_purpose text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE v_token uuid;
BEGIN
  DELETE FROM public.internal_call_tokens WHERE created_at < now() - interval '1 hour';
  INSERT INTO public.internal_call_tokens (purpose) VALUES (p_purpose) RETURNING token INTO v_token;
  RETURN v_token::text;
END $$;
REVOKE ALL ON FUNCTION public.issue_internal_call_token(text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.consume_internal_call_token(p_token uuid, p_purpose text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE v_found uuid;
BEGIN
  DELETE FROM public.internal_call_tokens
   WHERE token = p_token AND purpose = p_purpose AND created_at > now() - interval '10 minutes'
  RETURNING token INTO v_found;
  RETURN v_found IS NOT NULL;
END $$;
REVOKE ALL ON FUNCTION public.consume_internal_call_token(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_internal_call_token(uuid, text) TO service_role;

-- =====================================================================
-- 3. Funções reescritas com verificação de quem chama
-- =====================================================================
CREATE OR REPLACE FUNCTION public.apply_cupom(p_tenant_id uuid, p_codigo text, p_user_id uuid, p_agendamento_id uuid, p_valor_base numeric)
 RETURNS TABLE(ok boolean, motivo text, cupom_id uuid, valor_descontado numeric)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v record;
BEGIN
  IF NOT public.is_trusted_caller() THEN
    IF auth.uid() IS NULL OR (
         auth.uid() IS DISTINCT FROM p_user_id
         AND NOT EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role IN ('admin','ti'))
       ) THEN
      RETURN QUERY SELECT false,'Não autorizado'::text,NULL::uuid,NULL::numeric; RETURN;
    END IF;
  END IF;

  IF p_agendamento_id IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM public.agendamentos a
               WHERE a.id = p_agendamento_id AND a.user_id IS DISTINCT FROM p_user_id) THEN
      RETURN QUERY SELECT false,'Agendamento não pertence ao usuário'::text,NULL::uuid,NULL::numeric; RETURN;
    END IF;

    PERFORM pg_advisory_xact_lock(hashtextextended('cupom-uso:' || p_agendamento_id::text, 0));

    IF EXISTS (SELECT 1 FROM public.cupom_usos cu WHERE cu.agendamento_id = p_agendamento_id) THEN
      RETURN QUERY SELECT false,'Cupom já aplicado neste agendamento'::text,NULL::uuid,NULL::numeric; RETURN;
    END IF;
  END IF;

  SELECT * INTO v FROM public.validate_cupom(p_tenant_id, p_codigo, p_user_id, p_valor_base);
  IF NOT v.valido THEN
    RETURN QUERY SELECT false, v.motivo, v.cupom_id, NULL::numeric; RETURN;
  END IF;

  INSERT INTO public.cupom_usos (cupom_id, user_id, agendamento_id, valor_descontado)
  VALUES (v.cupom_id, p_user_id, p_agendamento_id, v.valor_descontado);

  RETURN QUERY SELECT true,'OK'::text, v.cupom_id, v.valor_descontado;
END $function$;

CREATE OR REPLACE FUNCTION public.count_subscription_uses_in_cycle(p_assinatura_id uuid, p_cycle_start date, p_cycle_end date)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT COUNT(*)::integer
  FROM public.plano_agendamentos_usos u
  JOIN public.agendamentos a ON a.id = u.agendamento_id
  WHERE u.assinatura_id = p_assinatura_id
    AND u.released_at IS NULL
    AND u.created_at >= (p_cycle_start::timestamp AT TIME ZONE 'America/Sao_Paulo')
    AND u.created_at < (p_cycle_end::timestamp AT TIME ZONE 'America/Sao_Paulo')
    AND COALESCE(a.status::text, '') NOT IN ('cancelled_by_user', 'cancelled_by_admin', 'excluido')
    AND (
      public.is_trusted_caller()
      OR EXISTS (
        SELECT 1 FROM public.assinaturas s
        WHERE s.id = p_assinatura_id
          AND (
            s.user_id = auth.uid()
            OR public.has_role(auth.uid(), 'admin'::public.app_role)
            OR public.has_role(auth.uid(), 'ti'::public.app_role)
            OR public.is_staff_of_barber(s.barbeiro_id)
          )
      )
    );
$function$;

-- =====================================================================
-- 4. Funções existentes: inclui a verificação sem reescrever o restante
-- =====================================================================
CREATE OR REPLACE FUNCTION pg_temp.patch_fn(p_fn regprocedure, p_old text, p_new text)
RETURNS void
LANGUAGE plpgsql
AS $pf$
DECLARE
  v_def text := pg_get_functiondef(p_fn);
  v_n integer;
BEGIN
  v_n := (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old);
  IF v_n <> 1 THEN
    RAISE EXCEPTION 'Correção de % esperava 1 ocorrência do trecho e encontrou %', p_fn, v_n;
  END IF;
  EXECUTE replace(v_def, p_old, p_new);
END $pf$;

SELECT pg_temp.patch_fn(
  'public.dispensar_debito_cliente(uuid,uuid,text)'::regprocedure,
  $o$PERFORM pg_advisory_xact_lock(hashtextextended('cancel-debt:' || p_cliente_id::text, 0));$o$,
  $n$IF NOT public.is_staff_for_client(p_cliente_id) THEN
    RAISE EXCEPTION 'NAO_AUTORIZADO' USING ERRCODE = '42501';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('cancel-debt:' || p_cliente_id::text, 0));$n$
);

SELECT pg_temp.patch_fn(
  'public.get_barber_dashboard_fast(uuid)'::regprocedure,
  $o$role IN ('admin','tenant_admin')$o$,
  $n$role IN ('admin','ti')$n$
);

SELECT pg_temp.patch_fn(
  'public.get_barber_dashboard_fast(uuid)'::regprocedure,
  $o$AND (b.user_id = v_user_id OR t.owner_user_id = v_user_id OR v_is_admin)$o$,
  $n$AND (b.user_id = v_user_id OR t.owner_user_id = v_user_id OR v_is_admin
           OR EXISTS (SELECT 1 FROM public.tenant_members tm WHERE tm.tenant_id = b.tenant_id AND tm.user_id = v_user_id))$n$
);

SELECT pg_temp.patch_fn(
  'public.get_barber_disparo_bundle(uuid)'::regprocedure,
  $o$IF NOT v_allowed THEN$o$,
  $n$IF NOT COALESCE(v_allowed, false) THEN$n$
);

SELECT pg_temp.patch_fn(
  'public.get_barber_pending_debts(uuid)'::regprocedure,
  $o$FOR r IN$o$,
  $n$IF NOT public.is_trusted_caller() THEN
    IF auth.uid() IS NULL THEN
      RAISE EXCEPTION 'AUTHENTICATION_REQUIRED' USING ERRCODE = '42501';
    END IF;
    IF NOT (
      public.has_role(auth.uid(), 'admin'::public.app_role)
      OR public.has_role(auth.uid(), 'ti'::public.app_role)
      OR (p_barbeiro_id IS NOT NULL AND public.is_staff_of_barber(p_barbeiro_id))
    ) THEN
      RAISE EXCEPTION 'NAO_AUTORIZADO' USING ERRCODE = '42501';
    END IF;
  END IF;

  FOR r IN$n$
);

SELECT pg_temp.patch_fn(
  'public.get_client_campaigns(uuid)'::regprocedure,
  $o$SELECT referral_code INTO v_code FROM public.profiles WHERE id = v_uid;$o$,
  $n$IF p_tenant_id IS NOT NULL AND NOT (
    EXISTS (SELECT 1 FROM public.profiles pr WHERE pr.id = v_uid AND pr.barbearia_preferida_id = p_tenant_id)
    OR EXISTS (SELECT 1 FROM public.tenant_clientes tc WHERE tc.user_id = v_uid AND tc.tenant_id = p_tenant_id)
    OR EXISTS (SELECT 1 FROM public.agendamentos a JOIN public.barbeiros b ON b.id = a.barbeiro_id
               WHERE a.user_id = v_uid AND b.tenant_id = p_tenant_id)
    OR p_tenant_id IN (SELECT public.caller_staff_tenant_ids())
    OR public.has_role(v_uid, 'admin'::public.app_role)
    OR public.has_role(v_uid, 'ti'::public.app_role)
  ) THEN
    RETURN jsonb_build_object('ok', false);
  END IF;

  SELECT referral_code INTO v_code FROM public.profiles WHERE id = v_uid;$n$
);

SELECT pg_temp.patch_fn(
  'public.get_client_loyalty_for_barber_view(uuid,uuid)'::regprocedure,
  $o$OR public.has_role(auth.uid(), 'tenant_admin'::public.app_role)$o$,
  $n$OR public.is_staff_of_barber(p_barbeiro_id)$n$
);

SELECT pg_temp.patch_fn(
  'public.get_client_loyalty_for_barber_view(uuid,uuid)'::regprocedure,
  $o$SELECT COALESCE(pontos, 0) INTO v_points$o$,
  $n$IF NOT (
    auth.uid() = p_user_id
    OR public.has_role(auth.uid(), 'admin'::public.app_role)
    OR public.has_role(auth.uid(), 'ti'::public.app_role)
    OR EXISTS (
      SELECT 1 FROM public.barbeiros b
      WHERE b.id = p_barbeiro_id
        AND (
          EXISTS (SELECT 1 FROM public.agendamentos a JOIN public.barbeiros bb ON bb.id = a.barbeiro_id
                  WHERE a.user_id = p_user_id AND bb.tenant_id = b.tenant_id)
          OR EXISTS (SELECT 1 FROM public.tenant_clientes tc
                     WHERE tc.user_id = p_user_id AND tc.tenant_id = b.tenant_id)
          OR EXISTS (SELECT 1 FROM public.assinaturas s JOIN public.barbeiros bs ON bs.id = s.barbeiro_id
                     WHERE s.user_id = p_user_id AND bs.tenant_id = b.tenant_id)
        )
    )
  ) THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;

  SELECT COALESCE(pontos, 0) INTO v_points$n$
);

SELECT pg_temp.patch_fn(
  'public.registrar_indicacao(uuid,text,text)'::regprocedure,
  $o$IF p_codigo IS NULL OR length(trim(p_codigo)) = 0 THEN RETURN NULL; END IF;$o$,
  $n$IF NOT public.is_trusted_caller()
     AND (auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM p_indicado_id) THEN
    RETURN NULL;
  END IF;

  IF p_codigo IS NULL OR length(trim(p_codigo)) = 0 THEN RETURN NULL; END IF;$n$
);

SELECT pg_temp.patch_fn(
  'public.use_credits_atomic(uuid,uuid,numeric)'::regprocedure,
  $o$-- Verificar se o usuário tem créditos suficientes$o$,
  $n$IF NOT public.is_trusted_caller() THEN
    IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM p_user_id THEN
      RETURN jsonb_build_object('success', false, 'error', 'Não autorizado');
    END IF;
    IF EXISTS (SELECT 1 FROM public.agendamentos a
               WHERE a.id = p_appointment_id AND a.user_id IS DISTINCT FROM p_user_id) THEN
      RETURN jsonb_build_object('success', false, 'error', 'Agendamento não pertence ao usuário');
    END IF;
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Valor inválido');
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('use-credits:' || p_user_id::text, 0));

  IF p_appointment_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.creditos c
    WHERE c.agendamento_usado_id = p_appointment_id AND c.usado = true
  ) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Créditos já utilizados neste agendamento');
  END IF;

  -- Verificar se o usuário tem créditos suficientes$n$
);

SELECT pg_temp.patch_fn(
  'public.send_agendamento_whatsapp_webhook(uuid,text,text)'::regprocedure,
  $o$headers := '{"Content-Type": "application/json"}'::jsonb,$o$,
  $n$headers := jsonb_build_object('Content-Type', 'application/json', 'x-internal-token', public.issue_internal_call_token('send-webhook-event')),$n$
);

-- =====================================================================
-- 5. Permissões de execução
-- =====================================================================
REVOKE ALL ON FUNCTION public.cancelar_agendamento_cliente(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cancelar_agendamento_cliente(uuid, uuid) TO service_role;

REVOKE ALL ON FUNCTION public.dispensar_debito_cliente(uuid, uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_barber_dashboard_fast(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_barber_disparo_bundle(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_barber_pending_debts(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_client_campaigns(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_client_loyalty_for_barber_view(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.registrar_indicacao(uuid, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.use_credits_atomic(uuid, uuid, numeric) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.apply_cupom(uuid, text, uuid, uuid, numeric) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.count_subscription_uses_in_cycle(uuid, date, date) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.dispensar_debito_cliente(uuid, uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_barber_dashboard_fast(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_barber_disparo_bundle(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_barber_pending_debts(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_client_campaigns(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_client_loyalty_for_barber_view(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.registrar_indicacao(uuid, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.use_credits_atomic(uuid, uuid, numeric) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.apply_cupom(uuid, text, uuid, uuid, numeric) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.count_subscription_uses_in_cycle(uuid, date, date) TO authenticated, service_role;

-- =====================================================================
-- 6. Assinaturas: cliente não ativa plano por conta própria nem troca o dono
-- =====================================================================
CREATE OR REPLACE FUNCTION public.guard_assinaturas_status()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY INVOKER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE'
     AND NEW.user_id IS DISTINCT FROM OLD.user_id
     AND NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'ASSINATURA_CLIENTE_IMUTAVEL' USING ERRCODE = '42501';
  END IF;

  IF public.has_role(auth.uid(), 'admin'::public.app_role)
     OR public.has_role(auth.uid(), 'ti'::public.app_role)
     OR public.is_staff_of_barber(NEW.barbeiro_id) THEN
    RETURN NEW;
  END IF;

  IF NEW.status = 'active' OR NEW.cash_payment_confirmed IS TRUE THEN
    NEW.status := 'suspended'::public.subscription_status;
    NEW.cash_payment_confirmed := false;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.create_cash_subscription(p_plano_id uuid, p_barbeiro_id uuid, p_replace boolean DEFAULT false)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_plano_tenant uuid;
  v_plano_ativo boolean;
  v_barb_tenant uuid;
  v_new uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'AUTHENTICATION_REQUIRED' USING ERRCODE = '42501';
  END IF;

  IF EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = v_uid AND p.blocked IS TRUE) THEN
    RAISE EXCEPTION 'CONTA_BLOQUEADA' USING ERRCODE = '42501';
  END IF;

  SELECT pl.tenant_id, COALESCE(pl.ativo, false) INTO v_plano_tenant, v_plano_ativo
  FROM public.planos pl WHERE pl.id = p_plano_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'PLANO_NAO_ENCONTRADO'; END IF;

  SELECT b.tenant_id INTO v_barb_tenant
  FROM public.barbeiros b
  WHERE b.id = p_barbeiro_id AND b.ativo = true AND b.deleted_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'BARBEIRO_INDISPONIVEL'; END IF;

  IF v_plano_tenant IS DISTINCT FROM v_barb_tenant THEN
    RAISE EXCEPTION 'PLANO_DE_OUTRA_BARBEARIA' USING ERRCODE = '42501';
  END IF;

  IF NOT v_plano_ativo AND NOT EXISTS (
    SELECT 1 FROM public.assinaturas a WHERE a.user_id = v_uid AND a.plano_id = p_plano_id
  ) THEN
    RAISE EXCEPTION 'PLANO_INDISPONIVEL';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('cash-subscription:' || v_uid::text, 0));

  IF EXISTS (
    SELECT 1 FROM public.assinaturas a
    WHERE a.user_id = v_uid
      AND a.payment_method = 'cash'
      AND a.cash_payment_confirmed IS NOT TRUE
      AND (
        COALESCE(a.usos_ciclo_atual, 0) > 0
        OR EXISTS (SELECT 1 FROM public.plano_agendamentos_usos u
                   WHERE u.assinatura_id = a.id AND u.released_at IS NULL)
      )
  ) THEN
    RAISE EXCEPTION 'PLANO_PAGAMENTO_PENDENTE'
      USING DETAIL = 'Existe um plano com pagamento na barbearia ainda não confirmado.';
  END IF;

  DELETE FROM public.assinaturas
  WHERE user_id = v_uid AND status IN ('suspended', 'pending_cash');

  INSERT INTO public.assinaturas (user_id, plano_id, barbeiro_id, status, payment_method, cash_payment_confirmed, next_billing_date)
  VALUES (
    v_uid, p_plano_id, p_barbeiro_id,
    'active'::public.subscription_status, 'cash'::public.payment_method, false,
    (((now() AT TIME ZONE 'America/Sao_Paulo')::date) + interval '1 month')::date
  )
  RETURNING id INTO v_new;

  DELETE FROM public.assinaturas
  WHERE user_id = v_uid AND status = 'active' AND id <> v_new
    AND (p_replace OR cash_payment_confirmed IS NOT TRUE);

  RETURN v_new;
END;
$function$;
REVOKE ALL ON FUNCTION public.create_cash_subscription(uuid, uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_cash_subscription(uuid, uuid, boolean) TO authenticated, service_role;

DROP POLICY IF EXISTS "Users can delete own pending subscriptions" ON public.assinaturas;
CREATE POLICY "Users can delete own pending subscriptions" ON public.assinaturas
  FOR DELETE TO authenticated
  USING (
    auth.uid() = user_id
    AND status = ANY (ARRAY['suspended'::public.subscription_status, 'pending_cash'::public.subscription_status])
    AND NOT (
      payment_method = 'cash'::public.payment_method
      AND cash_payment_confirmed IS NOT TRUE
      AND COALESCE(usos_ciclo_atual, 0) > 0
    )
  );

-- =====================================================================
-- 7. Ciclos de indicação: vencedor só pela apuração
-- =====================================================================
CREATE OR REPLACE FUNCTION public.guard_ciclos_indicacao_resultado()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY INVOKER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;
  IF public.has_role(auth.uid(), 'admin'::public.app_role)
     OR public.has_role(auth.uid(), 'ti'::public.app_role) THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.vencedor_id IS NOT NULL OR NEW.apurado_em IS NOT NULL OR NEW.status = 'apurado' THEN
      RAISE EXCEPTION 'RESULTADO_DO_CICLO_SO_PELA_APURACAO' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.vencedor_id IS DISTINCT FROM OLD.vencedor_id
     OR NEW.quantidade_indicacoes_vencedor IS DISTINCT FROM OLD.quantidade_indicacoes_vencedor
     OR NEW.apurado_em IS DISTINCT FROM OLD.apurado_em
     OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
     OR (NEW.status IS DISTINCT FROM OLD.status AND (NEW.status = 'apurado' OR OLD.status = 'apurado')) THEN
    RAISE EXCEPTION 'RESULTADO_DO_CICLO_SO_PELA_APURACAO' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_guard_ciclos_indicacao_resultado ON public.ciclos_indicacao;
CREATE TRIGGER trg_guard_ciclos_indicacao_resultado
BEFORE INSERT OR UPDATE ON public.ciclos_indicacao
FOR EACH ROW EXECUTE FUNCTION public.guard_ciclos_indicacao_resultado();

-- =====================================================================
-- 8. Suporte: datas definidas pelo servidor
-- =====================================================================
CREATE OR REPLACE FUNCTION public.guard_support_conversation_fields()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY INVOKER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    NEW.last_message_at := OLD.last_message_at;
    NEW.created_at := OLD.created_at;
    NEW.user_id := OLD.user_id;
  ELSE
    NEW.created_at := now();
    NEW.last_message_at := now();
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_guard_support_conversation_fields ON public.support_conversations;
CREATE TRIGGER trg_guard_support_conversation_fields
BEFORE INSERT OR UPDATE ON public.support_conversations
FOR EACH ROW EXECUTE FUNCTION public.guard_support_conversation_fields();

CREATE OR REPLACE FUNCTION public.guard_support_message_created_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY INVOKER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user IN ('authenticated', 'anon') THEN
    NEW.created_at := now();
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_guard_support_message_created_at ON public.support_messages;
CREATE TRIGGER trg_guard_support_message_created_at
BEFORE INSERT ON public.support_messages
FOR EACH ROW EXECUTE FUNCTION public.guard_support_message_created_at();

-- =====================================================================
-- 9. Rotinas agendadas passam a enviar uma senha de uso único
-- =====================================================================
SELECT length($cron$
  SELECT net.http_post(
    url := 'https://djtpzvujzmrrslirzwun.supabase.co/functions/v1/cleanup-pending-payments',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRqdHB6dnVqem1ycnNsaXJ6d3VuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjI2OTUwMTcsImV4cCI6MjA3ODI3MTAxN30.7rWUhWV7d5pdvEjTrnddBzo8gsRZBFrO6JtvDDpksb8',
      'x-internal-token', public.issue_internal_call_token('cleanup-pending-payments')
    ),
    body := '{"action": "auto_cleanup"}'::jsonb
  ) AS request_id;
$cron$);

SELECT length($cron$
  SELECT net.http_post(
    url := 'https://djtpzvujzmrrslirzwun.supabase.co/functions/v1/appointment-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRqdHB6dnVqem1ycnNsaXJ6d3VuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjI2OTUwMTcsImV4cCI6MjA3ODI3MTAxN30.7rWUhWV7d5pdvEjTrnddBzo8gsRZBFrO6JtvDDpksb8',
      'x-internal-token', public.issue_internal_call_token('appointment-reminders')
    ),
    body := '{}'::jsonb
  ) AS request_id;
$cron$);

SELECT length($cron$
  SELECT net.http_post(
    url := 'https://djtpzvujzmrrslirzwun.supabase.co/functions/v1/execute-scheduled-dispatches',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRqdHB6dnVqem1ycnNsaXJ6d3VuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjI2OTUwMTcsImV4cCI6MjA3ODI3MTAxN30.7rWUhWV7d5pdvEjTrnddBzo8gsRZBFrO6JtvDDpksb8',
      'x-internal-token', public.issue_internal_call_token('execute-scheduled-dispatches')
    ),
    body := jsonb_build_object('trigger', 'cron', 'time', now())
  );
$cron$);