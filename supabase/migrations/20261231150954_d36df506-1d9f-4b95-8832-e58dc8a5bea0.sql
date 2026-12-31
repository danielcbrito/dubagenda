CREATE TABLE public.stripe_subscription_receipts (
 session_id text PRIMARY KEY,
 user_id uuid NOT NULL,
 state text NOT NULL DEFAULT 'processing',
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.stripe_subscription_receipts TO service_role;
REVOKE ALL ON public.stripe_subscription_receipts FROM PUBLIC,anon,authenticated;
ALTER TABLE public.stripe_subscription_receipts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Service manages Stripe subscription receipts" ON public.stripe_subscription_receipts FOR ALL TO service_role USING(true) WITH CHECK(true);
CREATE INDEX stripe_subscription_receipts_user_id_idx ON public.stripe_subscription_receipts(user_id);
CREATE TRIGGER stripe_subscription_receipts_updated_at BEFORE UPDATE ON public.stripe_subscription_receipts FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();