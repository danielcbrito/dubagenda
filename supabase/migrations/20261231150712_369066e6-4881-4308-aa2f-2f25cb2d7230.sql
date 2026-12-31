CREATE OR REPLACE FUNCTION public.dispensar_debito_cliente(p_cliente_id uuid, p_item_id uuid DEFAULT NULL::uuid, p_motivo text DEFAULT 'liberado_manual'::text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  uid uuid := auth.uid();
  r public.informacoes_empresa%ROWTYPE;
  val jsonb;
  items jsonb;
  item jsonb;
  result_items jsonb := '[]'::jsonb;
  authorized_items jsonb := '[]'::jsonb;
  remaining numeric := 0;
  found_item boolean := false;
  allowed boolean;
  global_admin boolean;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'AUTHENTICATION_REQUIRED' USING ERRCODE='42501'; END IF;
  global_admin := public.has_role(uid,'admin'::public.app_role) OR public.has_role(uid,'ti'::public.app_role);
  IF p_motivo NOT IN ('liberado_manual','dispensado') THEN
    RAISE EXCEPTION 'MOTIVO_INVALIDO' USING ERRCODE='22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('cancel-debt:' || p_cliente_id::text,0));
  SELECT * INTO r FROM public.informacoes_empresa
   WHERE categoria='debitos_cliente' AND chave='debito_cancelamento_'||p_cliente_id::text FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('success',false,'error','Dívida não encontrada'); END IF;
  val := r.valor::jsonb;
  items := CASE WHEN jsonb_typeof(val->'itens')='array' THEN val->'itens' ELSE jsonb_build_array(val) END;
  FOR item IN SELECT * FROM jsonb_array_elements(items)
  LOOP
    allowed := global_admin OR EXISTS (
      SELECT 1 FROM public.barbeiros b LEFT JOIN public.tenants t ON t.id=b.tenant_id
      WHERE b.id::text=item->>'barbeiro_id'
        AND (b.user_id=uid OR t.owner_user_id=uid)
    );
    IF allowed AND (p_item_id IS NULL OR item->>'id'=p_item_id::text OR r.id=p_item_id)
       AND item->>'status'='pendente' THEN
      item := item || jsonb_build_object('status',p_motivo,'dispensado_em',now(),'dispensado_por',uid);
      found_item := true;
      authorized_items := authorized_items || jsonb_build_array(item);
    END IF;
    IF item->>'status'='pendente' THEN remaining := remaining + COALESCE((item->>'valor_taxa')::numeric,0); END IF;
    result_items := result_items || jsonb_build_array(item);
  END LOOP;
  IF NOT found_item THEN RAISE EXCEPTION 'NAO_AUTORIZADO_OU_DIVIDA_JA_LIBERADA' USING ERRCODE='42501'; END IF;
  val := val || jsonb_build_object('status',CASE WHEN remaining>0 THEN 'pendente' ELSE p_motivo END,
    'total_pendente',remaining,'valor_taxa',remaining,'dispensado_em',now(),'dispensado_por',uid,'itens',result_items);
  UPDATE public.informacoes_empresa SET valor=val::text,ativo=(remaining>0),atualizado_em=now() WHERE id=r.id;
  IF remaining=0 THEN
    INSERT INTO public.notificacoes(user_id,tipo,titulo,mensagem,created_at)
    VALUES(p_cliente_id,'taxa_dispensada','Taxa dispensada','Seu barbeiro dispensou a taxa pendente.',now());
  END IF;
  RETURN jsonb_build_object('success',true,'dispensado',true,'total_pendente',remaining,'data',jsonb_build_object('itens',authorized_items));
END $$;
REVOKE ALL ON FUNCTION public.dispensar_debito_cliente(uuid,uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.dispensar_debito_cliente(uuid,uuid,text) TO authenticated,service_role;