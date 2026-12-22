import { assertEquals, assertRejects } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { resolveBookingPixReceiver } from '../_shared/booking-payment-receiver.ts';
import { createWooviCharge } from '../_shared/woovi-charge.ts';
import { BookingPixAccountError, resolveWooviCredential, MAIN_WOOVI_ACCOUNT_BARBER_ID } from '../_shared/booking-payment-route.ts';
import { WooviError } from '../_shared/woovi-client.ts';

function mockAdmin(status = 'approved', provider = 'mercadopago') {
  const reads: Array<{ table: string; filters: Record<string, unknown>; operation: string }> = [];
  const writes: Array<{ table: string; operation: string; values: Record<string, unknown> }> = [];
  const admin: any = {
    auth: { admin: { getUserById: () => Promise.resolve({ data: { user: { email: 'test@example.com' } } }) } },
    from(table: string) {
      const entry = { table, filters: {} as Record<string, unknown>, operation: 'select' };
      reads.push(entry);
      const result = () => {
        if (entry.operation !== 'select') return { data: null, error: null };
        const rows: Record<string, unknown> = {
          barbeiros: entry.filters.tenant_id === 'tenant-test' ? { id: 'barber-test' } : null,
          barber_payment_accounts: { status, provider },
          barber_mp_credentials: { access_token: 'fake-seller-token', refresh_token: 'fake-refresh', expires_at: '2099-01-01T00:00:00Z' },
          barber_payment_credentials: { app_id: 'fake-own-woovi' },
          woovi_charges: { value_centavos: 2500, user_id: 'client-test', barbeiro_id: 'barber-test', br_code: null },
        };
        return { data: rows[table], error: null };
      };
      const query: any = {
        select() { return query; },
        eq(field: string, value: unknown) { entry.filters[field] = value; return query; },
        is(field: string, value: unknown) { entry.filters[field] = value; return query; },
        upsert(values: Record<string, unknown>) { entry.operation = 'upsert'; writes.push({ table, operation: 'upsert', values }); return query; },
        update(values: Record<string, unknown>) { entry.operation = 'update'; writes.push({ table, operation: 'update', values }); return query; },
        maybeSingle() { return Promise.resolve(result()); },
        single() { return Promise.resolve(result()); },
        then(resolve: (value: unknown) => unknown) { return Promise.resolve(result()).then(resolve); },
      };
      return query;
    },
  };
  return { admin, reads, writes };
}

Deno.test('approved Mercado Pago does not require Woovi credentials and stays tenant-scoped', async () => {
  const { admin, reads } = mockAdmin();
  const receiver = await resolveBookingPixReceiver(admin, 'barber-test', 'tenant-test');
  assertEquals(receiver.provider, 'mercadopago');
  assertEquals(reads.some(read => read.table === 'barber_payment_credentials'), false);
  assertEquals(reads.find(read => read.table === 'barber_payment_accounts')?.filters,
    { barbeiro_id: 'barber-test', tenant_id: 'tenant-test' });
});

Deno.test('another tenant cannot resolve the professional account', async () => {
  const { admin, reads } = mockAdmin();
  await assertRejects(() => resolveBookingPixReceiver(admin, 'barber-test', 'other-tenant'), BookingPixAccountError);
  assertEquals(reads.some(read => read.table === 'barber_mp_credentials'), false);
});

Deno.test('pending payment account fails before reservations or bank calls', async () => {
  const { admin, writes } = mockAdmin('pending');
  await assertRejects(() => resolveBookingPixReceiver(admin, 'barber-test', 'tenant-test'), BookingPixAccountError);
  assertEquals(writes.length, 0);
});

Deno.test('approved Woovi resolves its own credential', async () => {
  const { admin, reads } = mockAdmin('approved', 'woovi');
  const receiver = await resolveBookingPixReceiver(admin, 'barber-test', 'tenant-test');
  assertEquals(receiver.provider, 'woovi');
  assertEquals(receiver.credential, 'fake-own-woovi');
  assertEquals(reads.some(read => read.table === 'barber_mp_credentials'), false);
});

Deno.test('Mercado Pago booking generates unified QR using only the seller account and saves tracking', async () => {
  const { admin, writes } = mockAdmin();
  const receiver = await resolveBookingPixReceiver(admin, 'barber-test', 'tenant-test');
  const originalFetch = globalThis.fetch;
  let bankCalls = 0;
  globalThis.fetch = async (url, options) => {
    assertEquals(String(url), 'https://api.mercadopago.com/v1/payments');
    assertEquals(new Headers(options?.headers).get('Authorization'), 'Bearer fake-seller-token');
    assertEquals(new Headers(options?.headers).get('X-Idempotency-Key'), 'pix-book-pending-test');
    const body = JSON.parse(String(options?.body));
    assertEquals(body.transaction_amount, 25);
    assertEquals(body.external_reference, 'book-pending-test');
    bankCalls++;
    return new Response(JSON.stringify({ id: 123, status: 'pending', point_of_interaction: {
      transaction_data: { qr_code: 'fake-pix-payload', qr_code_base64: 'ZmFrZQ==' },
    } }), { headers: { 'Content-Type': 'application/json' } });
  };
  try {
    const charge = await createWooviCharge(admin, { barberId: 'barber-test', tenantId: 'tenant-test',
      receiver, userId: 'client-test', correlationID: 'book-pending-test', amount: 25,
      comment: 'Test booking', target: { pending_booking_id: 'pending-test' } });
    assertEquals(charge.pixQrCode, { encodedImage: 'data:image/png;base64,ZmFrZQ==', payload: 'fake-pix-payload' });
    assertEquals(charge.id, 'book-pending-test');
    assertEquals(bankCalls, 1);
    assertEquals(writes.find(write => write.operation === 'update')?.values.raw_response,
      { provider: 'mercadopago', id: 123, status: 'pending' });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

for (const lookupStatus of [400, 404, 200, 401, 403, 500, 422]) {
  Deno.test(`Woovi lookup ${lookupStatus}: creates only on confirmed absence, never marks paid`, async () => {
    const { admin, writes } = mockAdmin('approved', 'woovi');
    const originalFetch = globalThis.fetch;
    const calls: string[] = [];
    const chargeResponse = { charge: { identifier: 'bank-test', value: 2500,
      brCode: 'PIX-SIMULADO-NAO-PAGAR', qrCodeImage: '', status: 'ACTIVE' } };
    globalThis.fetch = async (url, options) => {
      const method = options?.method ?? 'GET';
      calls.push(method);
      assertEquals(new Headers(options?.headers).get('Authorization'), 'fake-own-woovi');
      if (method === 'GET') {
        assertEquals(String(url), 'https://api.woovi.com/api/v1/charge/book-pending-test');
        return new Response(JSON.stringify(lookupStatus === 200 ? chargeResponse :
          { error: 'Cobrança não encontrada' }), { status: lookupStatus });
      }
      assertEquals(String(url), 'https://api.woovi.com/api/v1/charge');
      assertEquals(JSON.parse(String(options?.body)), {
        correlationID: 'book-pending-test', value: 2500, comment: 'Test booking',
      });
      return new Response(JSON.stringify(chargeResponse));
    };
    try {
      const run = () => createWooviCharge(admin, { barberId: 'barber-test', tenantId: 'tenant-test',
        receiver: { provider: 'woovi', credential: 'fake-own-woovi' }, userId: 'client-test',
        correlationID: 'book-pending-test', amount: 25, comment: 'Test booking',
        target: { pending_booking_id: 'pending-test' } });
      if ([400, 404, 200].includes(lookupStatus)) {
        const result = await run();
        assertEquals(result.pixQrCode.payload, 'PIX-SIMULADO-NAO-PAGAR');
        assertEquals(result.status, 'ACTIVE');
        assertEquals(calls, lookupStatus === 200 ? ['GET'] : ['GET', 'POST']);
        assertEquals(writes.find(write => write.operation === 'update')?.values.br_code, 'PIX-SIMULADO-NAO-PAGAR');
        assertEquals(writes.some(write => write.values.status === 'PAID'), false);
      } else {
        await assertRejects(run, WooviError);
        assertEquals(calls, ['GET']);
        assertEquals(writes.some(write => write.operation === 'update'), false);
      }
    } finally { globalThis.fetch = originalFetch; }
  });
}

Deno.test('Woovi unrelated 400 or network failure never creates a second charge', async () => {
  const originalFetch = globalThis.fetch;
  try {
    for (const networkFailure of [false, true]) {
      const { admin } = mockAdmin('approved', 'woovi');
      let calls = 0;
      globalThis.fetch = async () => {
        calls++;
        if (networkFailure) throw new Error('Network unavailable');
        return new Response(JSON.stringify({ error: 'Credencial inválida' }), { status: 400 });
      };
      await assertRejects(() => createWooviCharge(admin, { barberId: 'barber-test', tenantId: 'tenant-test',
        receiver: { provider: 'woovi', credential: 'fake-own-woovi' }, userId: 'client-test',
        correlationID: 'book-pending-test', amount: 25, comment: 'Test booking' }));
      assertEquals(calls, 1);
    }
  } finally { globalThis.fetch = originalFetch; }
});
Deno.test('main Woovi credential is used only by its own account holder', () => {
  assertEquals(resolveWooviCredential(MAIN_WOOVI_ACCOUNT_BARBER_ID, null, ' main-app '), 'main-app');
  assertEquals(resolveWooviCredential(MAIN_WOOVI_ACCOUNT_BARBER_ID, 'own-app', 'main-app'), 'own-app');
  assertEquals(resolveWooviCredential(MAIN_WOOVI_ACCOUNT_BARBER_ID, null, undefined), null);
});

Deno.test('other professionals never receive through the main Woovi account', () => {
  assertEquals(resolveWooviCredential('0ee2c3be-9ef4-4933-83c7-bded1141e5c5', null, 'main-app'), null);
  assertEquals(resolveWooviCredential('0ee2c3be-9ef4-4933-83c7-bded1141e5c5', '  ', 'main-app'), null);
  assertEquals(resolveWooviCredential('0ee2c3be-9ef4-4933-83c7-bded1141e5c5', 'own-app', 'main-app'), 'own-app');
});
