# Architecture rules

- Keep barber payment configuration parsing and fallback selection in a pure library, and database/Reatime lifecycle in a dedicated hook; this makes the rules testable and prevents leaked subscriptions.
- Share client PIX eligibility through the payment library and preserve the latest authenticated identity in functional hook state updates; this prevents configuration responses from overwriting account eligibility.
- Scope booking payment configuration reads by both tenant and selected barber key; this prevents cross-tenant configuration reuse.
- Read approved booking payment providers through the narrow tenant-scoped RPC rather than exposing financial account rows; this preserves financial privacy under RLS.
- Route booking PIX through shared create-payment and normalize its unified checkout contract in a pure helper; both providers track confirmation through woovi_charges. Synchronize shared deployments from the barber app's canonical source, never from the stale client cash-only handler.
- Resolve the approved tenant-scoped receiver before creating booking holds; Mercado Pago uses the barber's seller token and Woovi its own credential, with no cross-provider fallback; the platform's main Woovi credential resolves only for its own account holder, in a pure helper, because for any other barber it would route money to a third party.
- Resolve a barber's effective day hours with the same pure helper in the client grid and in create-payment's final check (duplicated under src/lib and supabase/functions/_shared because Edge Functions cannot import src); a slot the grid offers must never be refused for hours or lunch.
- Resume the client's own identical PIX hold instead of treating it as a taken slot, and release a hold whose charge failed before a code was delivered; a failed attempt must not lock the slot.
- Record cancellation debt in an appointment status trigger within the same transaction; this covers direct writes as well as Edge Functions and prevents duplicate fees.
- Keep cancellation debts private; permit only the linked authenticated barber to read and waive their tenant-scoped debts through RLS plus an immutable-field trigger, and settle payments only via a service-only RPC after authoritative gateway lookup; this supports the existing barber panel without client self-release or forged payments.
- Enforce pending cancellation debts on appointment and booking-hold inserts, including service-role writes; this makes the client overlay non-authoritative and prevents API bypasses.
- Apply authoritative debt release events by row and tenant before revalidation, invalidating older reads; this unlocks immediately without clearing unrelated debts or allowing stale reads to restore a released block.
- Keep pre-signup WhatsApp OTP storage server-only with explicit frontend privilege revocation; verification codes must never be readable through browser database access.
- Use the shared request-security guards for authenticated and internal Edge Function calls; scheduled database callbacks carry purpose-bound one-use tokens because publishable keys do not authenticate a job.
- Create client cash subscriptions through the scoped database operation, never direct active inserts; this preserves first-visit payment while preventing repeated unconfirmed plan creation.
- Run every support-assistant tool for the authenticated customer only, with fixed purpose-built tools and no free-form table or SQL access; model-suggested identifiers are untrusted input.
