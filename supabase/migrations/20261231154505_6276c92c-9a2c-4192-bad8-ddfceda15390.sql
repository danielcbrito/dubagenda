-- Papel tenant_admin deixa de valer fora da própria barbearia.

DROP POLICY IF EXISTS "snapshot owner read" ON public.barber_home_snapshot;
CREATE POLICY "snapshot owner read" ON public.barber_home_snapshot
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.is_staff_of_barber(barbeiro_id));

DROP POLICY IF EXISTS staff_view_creditos ON public.creditos;
CREATE POLICY staff_view_creditos ON public.creditos
  FOR SELECT TO authenticated
  USING (public.is_staff_for_client(user_id));

DROP POLICY IF EXISTS staff_view_pontos ON public.pontos;
CREATE POLICY staff_view_pontos ON public.pontos
  FOR SELECT TO authenticated
  USING (public.is_staff_for_client(user_id));

DROP POLICY IF EXISTS barbers_insert_plan_payments ON public.pagamentos_plano_barbearia;
CREATE POLICY barbers_insert_plan_payments ON public.pagamentos_plano_barbearia
  FOR INSERT TO authenticated
  WITH CHECK (
    confirmado_por = auth.uid()
    AND (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.is_staff_of_barber(barbeiro_id))
  );

CREATE OR REPLACE FUNCTION public.admin_invalidar_indicacao(p_indicacao_id uuid, p_motivo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_indicacao record;
  v_credito record;
  v_credito_expirado boolean := false;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED' USING ERRCODE = '42501';
  END IF;

  IF p_motivo IS NULL OR length(trim(p_motivo)) < 3 THEN
    RAISE EXCEPTION 'Motivo é obrigatório (mínimo 3 caracteres)';
  END IF;

  SELECT * INTO v_indicacao FROM public.indicacoes WHERE id = p_indicacao_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Indicação não encontrada';
  END IF;

  -- Administração geral, ou dono de barbearia apenas para clientes da própria barbearia.
  IF NOT (
    public.has_role(auth.uid(), 'admin'::app_role)
    OR public.has_role(auth.uid(), 'ti'::app_role)
    OR (
      public.has_role(auth.uid(), 'tenant_admin'::app_role)
      AND (public.is_staff_for_client(v_indicacao.indicador_id)
           OR (v_indicacao.indicado_id IS NOT NULL AND public.is_staff_for_client(v_indicacao.indicado_id)))
    )
  ) THEN
    RAISE EXCEPTION 'UNAUTHORIZED' USING ERRCODE = '42501';
  END IF;

  IF v_indicacao.status = 'invalidado' THEN
    RAISE EXCEPTION 'Indicação já está invalidada';
  END IF;

  SELECT * INTO v_credito
    FROM public.creditos_indicacao
   WHERE indicacao_id = p_indicacao_id
   ORDER BY criado_em DESC
   LIMIT 1
   FOR UPDATE;

  IF FOUND AND v_credito.status = 'usado' THEN
    RAISE EXCEPTION 'Não é possível invalidar: o crédito desta indicação já foi consumido';
  END IF;

  UPDATE public.indicacoes
     SET status = 'invalidado',
         motivo_invalidacao = p_motivo
   WHERE id = p_indicacao_id;

  IF v_credito.id IS NOT NULL AND v_credito.status = 'disponivel' THEN
    UPDATE public.creditos_indicacao
       SET status = 'expirado'
     WHERE id = v_credito.id;
    v_credito_expirado := true;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'credito_expirado', v_credito_expirado,
    'indicacao_id', p_indicacao_id
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_plan_usage_for_barber_view(p_user_id uuid, p_barbeiro_id uuid)
 RETURNS TABLE(assinatura_id uuid, plan_limit integer, used_count integer, has_plan boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_allowed boolean;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  v_allowed := (
    auth.uid() = p_user_id
    OR public.has_role(auth.uid(), 'admin'::public.app_role)
    OR public.has_role(auth.uid(), 'ti'::public.app_role)
    OR public.is_staff_of_barber(p_barbeiro_id)
  );

  IF NOT v_allowed THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;

  RETURN QUERY
  WITH latest_sub AS (
    SELECT s.id, s.plano_id, s.next_billing_date, s.status::text AS sub_status
    FROM public.assinaturas s
    WHERE s.user_id = p_user_id
      AND s.status IN ('active', 'pending_cash')
    ORDER BY s.created_at DESC
    LIMIT 1
  ),
  cycle AS (
    SELECT
      ls.id,
      ls.plano_id,
      ls.sub_status,
      COALESCE((ls.next_billing_date - INTERVAL '1 month')::date, '-infinity'::date) AS cycle_start,
      COALESCE(ls.next_billing_date, 'infinity'::date) AS cycle_end
    FROM latest_sub ls
  )
  SELECT
    c.id AS assinatura_id,
    CASE
      WHEN c.sub_status = 'pending_cash' THEN 1
      ELSE COALESCE(p.limite_agendamentos_mes, 4)
    END::integer AS plan_limit,
    public.count_subscription_uses_in_cycle(c.id, c.cycle_start, c.cycle_end)::integer AS used_count,
    true AS has_plan
  FROM cycle c
  LEFT JOIN public.planos p ON p.id = c.plano_id

  UNION ALL

  SELECT
    NULL::uuid AS assinatura_id,
    4::integer AS plan_limit,
    0::integer AS used_count,
    false AS has_plan
  WHERE NOT EXISTS (SELECT 1 FROM latest_sub);
END;
$function$;