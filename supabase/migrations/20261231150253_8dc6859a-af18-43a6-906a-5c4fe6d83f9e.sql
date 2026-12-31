DO $do$
DECLARE d text;
BEGIN
  d := pg_get_functiondef('public.get_client_campaigns(uuid)'::regprocedure);
  IF position('(v_tenant IS NULL OR a.tenant_id = v_tenant)' in d) > 0 THEN
    EXECUTE replace(d, '(v_tenant IS NULL OR a.tenant_id = v_tenant)', 'EXISTS (SELECT 1 FROM public.barbeiros b_tenant WHERE b_tenant.id = a.barbeiro_id AND b_tenant.tenant_id = v_tenant)');
  END IF;
END $do$;