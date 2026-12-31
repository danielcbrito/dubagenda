// Charges an appointment the caller owns, at its saved price and through the
// shop's approved receiver. Barber and amount are never taken from the request.
import { corsHeaders } from 'npm:@supabase/supabase-js@2.95.3/cors';
import { requireUser, securityAdmin } from '../_shared/request-security.ts';
import { createWooviCharge } from '../_shared/woovi-charge.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const fail = (error: string, message: string, status = 400) => json({ error, message }, status);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const user = await requireUser(req);
  if (user instanceof Response) return user;

  let body: { agendamento_id?: unknown };
  try { body = await req.json(); } catch { return fail('BAD_JSON', 'JSON inválido'); }
  const appointmentId = body?.agendamento_id;
  if (typeof appointmentId !== 'string' || !/^[0-9a-f-]{36}$/i.test(appointmentId)) {
    return fail('MISSING_FIELDS', 'agendamento_id obrigatório');
  }

  const admin = securityAdmin();
  const { data: appointment, error } = await admin
    .from('agendamentos')
    .select('id, user_id, barbeiro_id, preco, preco_final, status')
    .eq('id', appointmentId)
    .maybeSingle();
  if (error) return fail('DB_ERROR', 'Não foi possível consultar o agendamento', 500);
  if (!appointment || appointment.user_id !== user.id) return fail('NOT_FOUND', 'Agendamento não encontrado', 404);
  if (!appointment.barbeiro_id || !['pending', 'confirmed'].includes(appointment.status)) {
    return fail('INVALID_APPOINTMENT', 'Agendamento não aceita pagamento');
  }

  const { data: barber } = await admin.from('barbeiros').select('tenant_id').eq('id', appointment.barbeiro_id).maybeSingle();
  if (!barber?.tenant_id) return fail('INVALID_APPOINTMENT', 'Profissional sem barbearia vinculada');

  try {
    const amount = Number(appointment.preco_final ?? appointment.preco);
    // deno-lint-ignore no-explicit-any
    const charge = await createWooviCharge(admin as any, {
      correlationID: appointment.id, userId: user.id, barberId: appointment.barbeiro_id, tenantId: barber.tenant_id,
      amount, comment: `Agendamento ${appointment.id.slice(0, 8)}`, target: { agendamento_id: appointment.id },
    });
    return json({
      ok: true,
      correlation_id: charge.id,
      br_code: charge.pixQrCode.payload,
      qr_code_image: charge.pixQrCode.encodedImage,
      value_centavos: Math.round(amount * 100),
    });
  } catch (e) {
    console.error('woovi-create-charge:', e instanceof Error ? e.message : 'erro');
    return fail('WOOVI_ERROR', 'Não foi possível gerar o PIX deste agendamento');
  }
});
