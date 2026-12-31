-- Read-only checks against the live database. Every row must return passed=true.
SELECT 'Customers cannot directly cancel another booking' AS rule,
       NOT has_function_privilege('authenticated', 'public.cancelar_agendamento_cliente(uuid,uuid)', 'EXECUTE') AS passed
UNION ALL
SELECT 'Anonymous visitors cannot waive debts',
       NOT has_function_privilege('anon', 'public.dispensar_debito_cliente(uuid,uuid,text)', 'EXECUTE')
UNION ALL
SELECT 'Anonymous visitors cannot register referrals',
       NOT has_function_privilege('anon', 'public.registrar_indicacao(uuid,text,text)', 'EXECUTE')
UNION ALL
SELECT 'Customers cannot issue internal call credentials',
       NOT has_function_privilege('authenticated', 'public.issue_internal_call_token(text)', 'EXECUTE')
UNION ALL
SELECT 'Customers cannot consume internal call credentials',
       NOT has_function_privilege('authenticated', 'public.consume_internal_call_token(uuid,text)', 'EXECUTE')
UNION ALL
SELECT 'Stripe activation receipts are unique and server-only',
       EXISTS (SELECT 1 FROM pg_constraint c WHERE c.conrelid = 'public.stripe_subscription_receipts'::regclass AND c.contype = 'p')
       AND NOT has_table_privilege('authenticated', 'public.stripe_subscription_receipts', 'INSERT');