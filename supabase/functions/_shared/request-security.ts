import { createClient } from 'npm:@supabase/supabase-js@2.95.3';
import { corsHeaders } from 'npm:@supabase/supabase-js@2.95.3/cors';
import { isInternalCredential, isOwnedRecord } from './security-policy.ts';

export function denyRequest(status = 403, message = 'Não autorizado'): Response {
  return new Response(JSON.stringify({ error: message }), {
    status, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

export function securityAdmin() {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function requireUser(req: Request) {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  if (!token) return denyRequest(401);
  const { data, error } = await securityAdmin().auth.getUser(token);
  if (error || !data.user) return denyRequest(401);
  return data.user;
}

/** Existing server callers retain their credential; scheduled calls use one-use tokens. */
export async function isInternalRequest(req: Request, purpose: string): Promise<boolean> {
  const bearer = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  if (isInternalCredential(bearer, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'))) return true;
  const token = req.headers.get('x-internal-token');
  if (!token || !/^[0-9a-f-]{36}$/i.test(token)) return false;
  const { data, error } = await securityAdmin().rpc('consume_internal_call_token', { p_token: token, p_purpose: purpose });
  return !error && data === true;
}

export async function requireInternal(req: Request, purpose: string): Promise<Response | null> {
  return await isInternalRequest(req, purpose) ? null : denyRequest(401);
}

export async function requireGlobalAdmin(req: Request): Promise<Response | null> {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const { data, error } = await securityAdmin().from('user_roles').select('role').eq('user_id', user.id).in('role', ['admin', 'ti']);
  return !error && data?.length ? null : denyRequest();
}

export async function canManageBarber(actorId: string, barberId: string): Promise<boolean> {
  const admin = securityAdmin();
  const { data: barber } = await admin.from('barbeiros').select('user_id, tenant_id').eq('id', barberId).maybeSingle();
  if (!barber) return false;
  if (isOwnedRecord(actorId, barber.user_id)) return true;
  const { data: roles } = await admin.from('user_roles').select('role').eq('user_id', actorId).in('role', ['admin', 'ti']);
  if (roles?.length) return true;
  if (!barber.tenant_id) return false;
  const { data: tenant } = await admin.from('tenants').select('owner_user_id').eq('id', barber.tenant_id).maybeSingle();
  if (isOwnedRecord(actorId, tenant?.owner_user_id)) return true;
  const { data: member } = await admin.from('tenant_members').select('id').eq('tenant_id', barber.tenant_id).eq('user_id', actorId).in('role', ['admin', 'tenant_admin', 'unit_admin']).limit(1);
  return !!member?.length;
}

export async function requireAppointmentAuthority(req: Request, appointmentId: string, staffOnly = false): Promise<Response | null> {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  if (!/^[0-9a-f-]{36}$/i.test(appointmentId ?? '')) return denyRequest(400, 'Agendamento inválido');
  const { data: appointment } = await securityAdmin().from('agendamentos').select('user_id, barbeiro_id').eq('id', appointmentId).maybeSingle();
  if (!appointment) return denyRequest(404, 'Agendamento não encontrado');
  if (!staffOnly && isOwnedRecord(user.id, appointment.user_id)) return null;
  return await canManageBarber(user.id, appointment.barbeiro_id) ? null : denyRequest();
}