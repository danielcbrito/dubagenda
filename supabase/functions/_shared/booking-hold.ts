export interface BookingHold {
  id: string;
  servico_id: string;
  hora: string;
  duracao: number;
  preco: number | string;
  payment_method?: string | null;
  payment_intent_id?: string | null;
  pix_payload?: string | null;
  pix_qr_code?: string | null;
}

const hhmm = (time: string) => String(time).slice(0, 5);
const cents = (value: number | string) => Math.round(Number(value) * 100);

/**
 * Reserva PIX ainda válida do próprio cliente para exatamente o mesmo pedido.
 * Reaproveitá-la evita que uma tentativa anterior bloqueie a nova e mantém a
 * mesma cobrança, sem gerar um segundo PIX para o mesmo horário.
 */
export function findReusableHold<T extends BookingHold>(
  ownActiveHolds: ReadonlyArray<T>,
  request: { servico_id: string; hora: string; duracao: number; preco: number },
): T | null {
  return ownActiveHolds.find(hold =>
    hold.payment_method === 'pix' &&
    hold.servico_id === request.servico_id &&
    hhmm(hold.hora) === hhmm(request.hora) &&
    Number(hold.duracao) === Number(request.duracao) &&
    cents(hold.preco) === cents(request.preco)
  ) ?? null;
}

/** Só existe checkout para reexibir quando o código PIX já foi salvo na reserva. */
export function hasPixCheckout(hold: BookingHold | null): boolean {
  return Boolean(hold?.pix_payload && hold.payment_intent_id);
}
