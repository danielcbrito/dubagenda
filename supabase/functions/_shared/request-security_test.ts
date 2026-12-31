import { requireUser, requireInternal, requireGlobalAdmin, requireAppointmentAuthority } from './request-security.ts';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

Deno.test('anonymous customer requests are rejected before database access', async () => {
  const request = new Request('https://example.test', { method: 'POST' });
  const user = await requireUser(request);
  assert(user instanceof Response && user.status === 401, 'anonymous customer must be rejected');
  const administrator = await requireGlobalAdmin(request);
  assert(administrator instanceof Response && administrator.status === 401, 'anonymous administrator must be rejected');
  const appointment = await requireAppointmentAuthority(request, '00000000-0000-4000-8000-000000000000');
  assert(appointment instanceof Response && appointment.status === 401, 'anonymous appointment mutation must be rejected');
});

Deno.test('scheduled operations reject a missing machine credential', async () => {
  const request = new Request('https://example.test', { method: 'POST' });
  for (const purpose of ['appointment-reminders', 'cleanup-pending-payments', 'execute-scheduled-dispatches', 'google-calendar-sync', 'release-barber-payment']) {
    const response = await requireInternal(request, purpose);
    assert(response instanceof Response && response.status === 401, `${purpose} must reject unauthenticated callers`);
  }
});

Deno.test('invalid internal token cannot reach the database', async () => {
  const request = new Request('https://example.test', { headers: { 'x-internal-token': 'not-a-valid-token' } });
  const response = await requireInternal(request, 'appointment-reminders');
  assert(response instanceof Response && response.status === 401, 'invalid token must be rejected');
});