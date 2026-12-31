interface UnifiedBookingPixResponse {
  pendingBookingId?: string | undefined;
  pendingBooking?: { expires_at?: string | undefined; preco?: number };
  wooviPayment?: {
    value?: number | undefined;
    pixQrCode?: { encodedImage?: string | undefined; payload?: string };
  };
}

interface BookingPixInput {
  bookingData: {
    servico_id: string;
    barbeiro_id: string | null;
    data: string;
    hora: string;
    duracao: number;
    preco: number;
    observacoes?: string | undefined;
  };
  tenantId: string | null;
  serviceIds: string[];
  rescheduleFromId?: string | undefined;
  consumeRedemptionOnPaidBooking: boolean;
}

/** New bookings have no appointment ID: create-payment creates the hold first. */
export function buildBookingPixRequest(input: BookingPixInput) {
  if (!input.tenantId || !input.bookingData.barbeiro_id) {
    throw new Error('Selecione uma barbearia e um profissional para gerar o PIX.');
  }
  return {
    functionName: 'create-payment' as const,
    body: {
      bookingData: {
        ...input.bookingData,
        tenant_id: input.tenantId,
        servico_ids: [...new Set(input.serviceIds)],
      },
      metodo: 'pix' as const,
      rescheduleFromId: input.rescheduleFromId,
      consumeRedemptionOnPaidBooking: input.consumeRedemptionOnPaidBooking,
    },
  };
}

/** Both gateways share woovi_charges tracking in the unified payment contract. */
export function normalizeBookingPixCheckout(
  response: UnifiedBookingPixResponse | null | undefined,
  bookingValue: number,
  now = Date.now(),
) {
  const pendingBookingId = response?.pendingBookingId;
  const qr = response?.wooviPayment?.pixQrCode;
  if (!pendingBookingId || !qr?.payload?.trim()) {
    throw new Error('Não foi possível gerar o PIX. A resposta não contém a reserva ou o código de pagamento.');
  }
  const value = response?.wooviPayment?.value ?? response?.pendingBooking?.preco ?? bookingValue;
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error('O valor da cobrança PIX é inválido.');
  }
  const returnedExpiry = response?.pendingBooking?.expires_at;
  return {
    pixQrCode: qr.encodedImage?.replace(/^data:image\/png;base64,/, '') ?? '',
    pixPayload: qr.payload,
    pendingBookingId,
    provider: 'woovi' as const,
    correlationId: `book-${pendingBookingId}`,
    expiresAt: returnedExpiry && Number.isFinite(Date.parse(returnedExpiry))
      ? returnedExpiry
      : new Date(now + 30 * 60 * 1000).toISOString(),
    value,
  };
}