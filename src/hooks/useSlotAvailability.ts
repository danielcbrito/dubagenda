import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { format } from 'date-fns';
import { resolveBarberDayHours } from "@/lib/business-hours";

/**
 * HOOK DE DISPONIBILIDADE DE HORÁRIOS - V4 (PARTIAL UPDATES)
 * 
 * MELHORIAS NA V4:
 * - Updates parciais: apenas slots que mudaram são atualizados no state
 * - Sem re-render completo da lista
 * - Mantém posição do scroll
 * - Transições suaves
 * 
 * REGRA DE DISPONIBILIDADE:
 * próximo_horário_disponível = horário_fim_do_serviço (sem intervalo artificial)
 */

export interface TimeSlot {
  time: string;
  available: boolean;
  blockedReason?: 'occupied' | 'minimum_advance' | 'lunch' | 'lunch_buffer' | 'closed' | undefined;
}

interface OccupiedSlot {
  hora: string;
  duracao: number;
  status: string | null;
  source: 'agendamento' | 'pending_booking';
  fim?: string | undefined;
  fimComDelay?: string | undefined;
}

interface AvailabilityResponse {
  success: boolean;
  date: string;
  slots: TimeSlot[];
  occupiedSlots: OccupiedSlot[];
  message?: string | undefined;
}

interface AvailabilityResponseEnvelope {
  success?: boolean | undefined;
  date?: string | undefined;
  slots?: TimeSlot[] | undefined;
  occupiedSlots?: OccupiedSlot[] | undefined;
  message?: string | undefined;
  data?: {
    success?: boolean | undefined;
    date?: string | undefined;
    slots?: TimeSlot[] | undefined;
    occupiedSlots?: OccupiedSlot[] | undefined;
    message?: string | undefined;
  };
}

function normalizeAvailabilityResponse(payload: AvailabilityResponseEnvelope): AvailabilityResponse {
  const hasNestedData = !!payload.data && (
    Array.isArray(payload.data.slots) ||
    Array.isArray(payload.data.occupiedSlots) ||
    typeof payload.data.message === 'string' ||
    typeof payload.data.success === 'boolean'
  );

  const normalized = hasNestedData ? payload.data! : payload;

  return {
    success: normalized.success ?? true,
    date: normalized.date ?? '',
    slots: normalized.slots ?? [],
    occupiedSlots: normalized.occupiedSlots ?? [],
    message: normalized.message,
  };
}

const SUPABASE_URL = 'https://djtpzvujzmrrslirzwun.supabase.co';

// Constantes de configuração padrão
const DEFAULT_DELAY_MINUTES = 0;
const SLOT_INTERVAL = 30; // 30 min padrão Dub se não houver config específica
const MINIMUM_ADVANCE_MINUTES = 30; // 30 min de antecedência

/** Normaliza o intervalo da grade: aceita apenas valores plausíveis (5–120 min) */
function normalizeSlotInterval(value: unknown): number | null {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n) || n < 5 || n > 120) return null;
  return Math.round(n);
}

function timeToMinutes(timeStr: string): number {
  const parts = timeStr.split(':').map(Number);
  return (parts[0] ?? Number.NaN) * 60 + (parts[1] ?? Number.NaN);
}

function minutesToTime(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}`;
}

/**
 * Compara dois arrays de slots e retorna se são diferentes
 */
function slotsAreDifferent(oldSlots: TimeSlot[], newSlots: TimeSlot[]): boolean {
  if (oldSlots.length !== newSlots.length) return true;
  
  for (let i = 0; i < oldSlots.length; i++) {
    if (oldSlots[i]?.time !== newSlots[i]?.time ||
        oldSlots[i]?.available !== newSlots[i]?.available ||
        oldSlots[i]?.blockedReason !== newSlots[i]?.blockedReason) {
      return true;
    }
  }
  return false;
}

/**
 * Aplica updates parciais aos slots existentes
 * Retorna um novo array apenas se houve mudanças
 */
function applyPartialUpdate(existingSlots: TimeSlot[], newSlots: TimeSlot[]): TimeSlot[] | null {
  if (existingSlots.length === 0) return newSlots;
  if (newSlots.length === 0) return null;
  
  // Criar mapa dos novos slots
  const newSlotsMap = new Map<string, TimeSlot>();
  newSlots.forEach(slot => newSlotsMap.set(slot.time, slot));
  
  let hasChanges = false;
  const updatedSlots = existingSlots.map(existingSlot => {
    const newSlot = newSlotsMap.get(existingSlot.time);
    
    if (!newSlot) {
      // Slot removido - manter como indisponível
      if (existingSlot.available) {
        hasChanges = true;
        return { ...existingSlot, available: false, blockedReason: 'occupied' as const };
      }
      return existingSlot;
    }
    
    // Verificar se o slot mudou
    if (existingSlot.available !== newSlot.available || 
        existingSlot.blockedReason !== newSlot.blockedReason) {
      hasChanges = true;
      return newSlot;
    }
    
    return existingSlot;
  });
  
  // Verificar se há novos slots que não existiam
  const existingTimes = new Set(existingSlots.map(s => s.time));
  const newUniqueTimes = newSlots.filter(s => !existingTimes.has(s.time));
  
  if (newUniqueTimes.length > 0) {
    hasChanges = true;
    // Inserir novos slots na posição correta
    const allSlots = [...updatedSlots, ...newUniqueTimes];
    allSlots.sort((a, b) => timeToMinutes(a.time) - timeToMinutes(b.time));
    return allSlots;
  }
  
  return hasChanges ? updatedSlots : null;
}

export function useSlotAvailability(
  selectedDate: Date | undefined,
  serviceDuration: number,
  excludeAppointmentId?: string | null,
  barbeiroId?: string | null,
  tenantId?: string | null
) {
  const [slots, setSlots] = useState<TimeSlot[]>([]);
  // Inicializa como `true` quando os inputs já estão prontos para evitar
  // que a UI mostre "agenda cheia" no primeiro render antes do fetch iniciar.
  const [loading, setLoading] = useState<boolean>(
    () => Boolean(selectedDate && barbeiroId && serviceDuration > 0)
  );
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [occupiedSlots, setOccupiedSlots] = useState<OccupiedSlot[]>([]);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const selectedDateKey = selectedDate ? format(selectedDate, 'yyyy-MM-dd') : '';

  useEffect(() => {
    const interval = setInterval(() => setNowTick(Date.now()), 30000);
    return () => clearInterval(interval);
  }, []);

  const prevDateBarberRef = useRef<string>('');
  // Ao mudar data/barbeiro, resetar refs e slots para forçar load completo
  // e evitar que a UI use dados stale do request anterior. Mantém slots visíveis se apenas re-renderizar.
  useEffect(() => {
    const currentKey = `${selectedDateKey}_${barbeiroId ?? ''}`;
    if (prevDateBarberRef.current !== currentKey) {
      prevDateBarberRef.current = currentKey;
      isInitialLoadRef.current = true;
      lastSlotsRef.current = [];
      setSlots([]);
      setOccupiedSlots([]);
      setHasLoaded(false);
      if (selectedDate && barbeiroId && serviceDuration > 0) {
        setLoading(true);
      }
    }
  }, [selectedDateKey, barbeiroId, serviceDuration]);

  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const isInitialLoadRef = useRef(true);
  const lastSlotsRef = useRef<TimeSlot[]>([]);

  /**
   * Função principal que carrega os slots do BACKEND
   * Usa partial updates para evitar re-render completo
   */
  const loadSlots = useCallback(async (forceFullUpdate = false) => {
    if (!selectedDate || serviceDuration <= 0) {
      console.log('[useSlotAvailability] Data ou duração inválida, limpando slots');
      setSlots([]);
      setOccupiedSlots([]);
      lastSlotsRef.current = [];
      isInitialLoadRef.current = true;
      setLoading(false);
      setHasLoaded(false);
      return;
    }

    // Regra crítica: disponibilidade SEMPRE por barbeiro
    if (!barbeiroId) {
      console.log('[useSlotAvailability] Barbeiro não selecionado, não consultar disponibilidade global');
      setSlots([]);
      setOccupiedSlots([]);
      setError(null);
      lastSlotsRef.current = [];
      isInitialLoadRef.current = true;
      setLoading(false);
      setHasLoaded(false);
      return;
    }

    // Cancelar requisição anterior se existir
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    abortControllerRef.current = new AbortController();

    // Só mostrar loading no load inicial (ou quando forçado). Atualizações
    // silenciosas via polling/realtime não devem piscar spinner na UI.
    if (isInitialLoadRef.current || forceFullUpdate) {
      setLoading(true);
    }
    setError(null);



    const dateStr = format(selectedDate, 'yyyy-MM-dd');

    console.log('[useSlotAvailability] Buscando slots...', isInitialLoadRef.current ? '(inicial)' : '(update parcial)', barbeiroId ? `barbeiro: ${barbeiroId}` : `tenant: ${tenantId === null ? 'DUB' : (tenantId || 'N/A')}`);

    try {
      // Garantir headers de auth (apikey + Authorization) para evitar 401
      // quando verify_jwt está habilitado na Edge Function.
      const { data: { session } } = await supabase.auth.getSession();
      const accessToken = session?.access_token;
      const SUPABASE_ANON_KEY = (supabase as any).supabaseKey
        || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRqdHB6dnVqem1ycnNsaXJ6d3VuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjI2OTUwMTcsImV4cCI6MjA3ODI3MTAxN30.7rWUhWV7d5pdvEjTrnddBzo8gsRZBFrO6JtvDDpksb8';

      const response = await fetch(
        `${SUPABASE_URL}/functions/v1/check-availability`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'apikey': SUPABASE_ANON_KEY,
            'Authorization': `Bearer ${accessToken || SUPABASE_ANON_KEY}`,
          },
          body: JSON.stringify({
            date: dateStr,
            duration: serviceDuration,
            excludeAppointmentId: excludeAppointmentId || undefined,
            barbeiroId: barbeiroId || undefined,
            barberId: barbeiroId || undefined, // compatibilidade com versões antigas da Edge Function (camelCase)
            barbeiro_id: barbeiroId || undefined, // compatibilidade com deployments legados (snake_case)
            barber_id: barbeiroId || undefined, // compatibilidade com payload EN legado (snake_case)
            tenantId: tenantId !== undefined ? tenantId : undefined
          }),
          signal: abortControllerRef.current.signal
        }
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const rawData: AvailabilityResponseEnvelope = await response.json();
      const data = normalizeAvailabilityResponse(rawData);

      if (!data.success) {
        throw new Error(data.message || 'Erro ao verificar disponibilidade');
      }

      // ============================================
      // PARTIAL UPDATE: Atualizar apenas slots que mudaram
      // ============================================
      let responseSlots = data.slots;
      const responseOccupied = data.occupiedSlots;

      // ============================================
      // ISOLAMENTO DE EXPEDIENTE PESSOAL DO PROFISSIONAL E MULTI-TENANT:
      // Se a Edge Function remota foi limitada pela loja legada (ex: fechamento às 20:00 ou abertura às 09:00),
      // ou se o barbeiro/barbearia teve seus horários alterados no painel,
      // sincronizamos os slots reais com a configuração mais recente (unidade ou barbeiro).
      // ============================================
      let barberCloseMin: number | null = null;
      if (barbeiroId || tenantId) {
        try {
          const dateObj = new Date(dateStr + 'T12:00:00');
          const dayOfWeek = dateObj.getDay();

          // 1) Checar exceção do barbeiro para a data
          let excBarberData: any = null;
          if (barbeiroId) {
            const { data } = await supabase
              .from('horarios_excepcionais_barbeiro')
              .select('*')
              .eq('barbeiro_id', barbeiroId)
              .eq('data', dateStr)
              .maybeSingle();
            excBarberData = data;
          }

          // 2) Checar exceção da barbearia para a data
          let excGlobalData: any = null;
          let globalExceptionQuery = supabase
            .from('horarios_excepcionais')
            .select('*')
            .eq('data', dateStr);
          if (tenantId) globalExceptionQuery = globalExceptionQuery.eq('tenant_id', tenantId);
          const { data: gExc } = await globalExceptionQuery.maybeSingle();
          excGlobalData = gExc;

          // 3) Checar config semanal da unidade (loja)
          let unidadeConfig: any = null;
          if (tenantId) {
            const { data: uData } = await supabase
              .from('configuracoes_horario_unidade')
              .select('*')
              .eq('tenant_id', tenantId)
              .eq('dia_semana', dayOfWeek)
              .order('unidade_id', { nullsFirst: false })
              .limit(1)
              .maybeSingle();
            unidadeConfig = uData;
          }

          // 4) Checar config semanal pessoal do barbeiro
          let barberDayConfig: any = null;
          if (barbeiroId) {
            const { data: bcData } = await supabase
              .from('configuracoes_horario_barbeiro')
              .select('*')
              .eq('barbeiro_id', barbeiroId)
              .eq('dia_semana', dayOfWeek)
              .maybeSingle();
            barberDayConfig = bcData;
          }

          // 5) Resolver a configuração efetiva com base em frescor (updated_at) e hierarquia
          let effectiveConfig: any = null;
          let configSource = 'nenhuma';

          if (excBarberData) {
            effectiveConfig = excBarberData;
            configSource = 'EXCEÇÃO BARBEIRO';
          } else if (excGlobalData) {
            effectiveConfig = excGlobalData;
            configSource = 'EXCEÇÃO BARBEARIA';
          } else if (unidadeConfig && unidadeConfig.aberto === false) {
            // Loja expressamente fechada naquele dia -> fechado
            effectiveConfig = { aberto: false };
            configSource = 'BARBEARIA FECHADA';
          } else if (barberDayConfig && unidadeConfig) {
            const barberUpdated = barberDayConfig.updated_at ? new Date(barberDayConfig.updated_at).getTime() : 0;
            const unitUpdated = unidadeConfig.updated_at ? new Date(unidadeConfig.updated_at).getTime() : 0;

            if (unitUpdated > barberUpdated) {
              effectiveConfig = resolveBarberDayHours(barberDayConfig, unidadeConfig);
              configSource = 'CONFIG UNIDADE (mais recente)';
            } else {
              effectiveConfig = barberDayConfig;
              configSource = 'CONFIG BARBEIRO (mais recente)';
            }
          } else if (barberDayConfig) {
            effectiveConfig = barberDayConfig;
            configSource = 'CONFIG BARBEIRO';
          } else if (unidadeConfig) {
            effectiveConfig = unidadeConfig;
            configSource = 'CONFIG UNIDADE';
          }

          if (effectiveConfig && effectiveConfig.aberto === false) {
            responseSlots = [];
          } else if (effectiveConfig && effectiveConfig.aberto !== false) {
            const barberOpenMin = timeToMinutes(effectiveConfig.hora_abertura || '09:00');
            barberCloseMin = timeToMinutes(effectiveConfig.hora_fechamento || '20:00');

            const firstSlot = responseSlots.length > 0 ? responseSlots[0] : null;
            const firstSlotStartMin = firstSlot ? timeToMinutes(firstSlot.time) : -1;
            const lastSlot = responseSlots.length > 0 ? responseSlots[responseSlots.length - 1] : null;
            const lastSlotEndMin = lastSlot ? timeToMinutes(lastSlot.time) + serviceDuration : -1;

            // Sincroniza se o início mudou (ex: 00:40/00:45 vs 09:00), o fim mudou (ex: 23:55 vs 20:00),
            // ou se a Edge Function retornou 0 slots mas a barbearia/barbeiro está aberta
            const needsSync =
              responseSlots.length === 0 ||
              firstSlotStartMin !== barberOpenMin ||
              lastSlotEndMin !== barberCloseMin;

            if (needsSync && barberCloseMin > barberOpenMin) {
              console.log(`[useSlotAvailability] Sincronizando slots com ${configSource}: ${effectiveConfig.hora_abertura} - ${effectiveConfig.hora_fechamento}`);

              let tenantSlotInterval: number | null = null;
              if (tenantId) {
                const { data: tData } = await supabase
                  .from('tenants')
                  .select('slot_interval_minutes')
                  .eq('id', tenantId)
                  .maybeSingle();
                tenantSlotInterval = normalizeSlotInterval(tData?.slot_interval_minutes);
              }
              const slotInterval =
                normalizeSlotInterval(effectiveConfig.slot_interval_minutes) ?? tenantSlotInterval ?? 30;

              const lunchStart = effectiveConfig.hora_almoco_inicio ? timeToMinutes(effectiveConfig.hora_almoco_inicio) : null;
              const lunchEnd = effectiveConfig.hora_almoco_fim ? timeToMinutes(effectiveConfig.hora_almoco_fim) : null;
              const lunchEndWithBuffer = lunchEnd !== null ? lunchEnd + 10 : null;

              const brasilNow = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }));
              const todayStr = `${brasilNow.getFullYear()}-${String(brasilNow.getMonth() + 1).padStart(2, '0')}-${String(brasilNow.getDate()).padStart(2, '0')}`;
              const isToday = dateStr === todayStr;
              const currentMinutes = brasilNow.getHours() * 60 + brasilNow.getMinutes();
              const minAdvance = isToday ? currentMinutes + MINIMUM_ADVANCE_MINUTES : 0;

              const dynamicSlots: TimeSlot[] = [];

              for (let s = barberOpenMin; s < barberCloseMin; s += slotInterval) {
                const timeStr = minutesToTime(s);
                const sEnd = s + serviceDuration;

                if (sEnd > barberCloseMin) continue;

                if (lunchStart !== null && lunchEndWithBuffer !== null && s < lunchEndWithBuffer && sEnd > lunchStart) {
                  dynamicSlots.push({
                    time: timeStr,
                    available: false,
                    blockedReason: s < (lunchEnd ?? 0) ? 'lunch' : 'lunch_buffer'
                  });
                  continue;
                }

                if (isToday && s < minAdvance) {
                  dynamicSlots.push({ time: timeStr, available: false, blockedReason: 'minimum_advance' });
                  continue;
                }

                let isBlocked = false;
                for (const occ of responseOccupied) {
                  const occStart = timeToMinutes(occ.hora);
                  const occEnd = occStart + occ.duracao;
                  if (s < occEnd && sEnd > occStart) {
                    isBlocked = true;
                    break;
                  }
                }

                dynamicSlots.push({
                  time: timeStr,
                  available: !isBlocked,
                  blockedReason: isBlocked ? 'occupied' : undefined
                });
              }

              responseSlots = dynamicSlots;
            }
          } else {
            // Nenhuma configuração de expediente encontrada — usar padrão
            // para permitir filtragem por horário de fechamento.
            barberCloseMin = timeToMinutes('20:00');
          }
        } catch (syncErr) {
          console.warn('[useSlotAvailability] Falha ao sincronizar horário do barbeiro:', syncErr);
        }
      }

      // Always-on defense-in-depth: never show slots whose service would
      // extend past the barber's closing time, regardless of whether slots
      // came from the Edge Function or were generated locally.
      if (barberCloseMin !== null && serviceDuration > 0 && responseSlots) {
        responseSlots = responseSlots.filter((slot) => {
          const slotStart = timeToMinutes(slot.time);
          return slotStart + serviceDuration <= barberCloseMin;
        });
      }

      if (isInitialLoadRef.current || forceFullUpdate || lastSlotsRef.current.length === 0) {
        // Primeiro load ou força update: substituir tudo
        console.log('[useSlotAvailability] Load completo:', responseSlots.length, 'slots');
        setSlots(responseSlots);
        lastSlotsRef.current = responseSlots;
        isInitialLoadRef.current = false;
      } else {
        // Update parcial: atualizar apenas o que mudou
        const updatedSlots = applyPartialUpdate(lastSlotsRef.current, responseSlots);
        
        if (updatedSlots) {
          // Contar quantos slots mudaram
          let changedCount = 0;
          for (let i = 0; i < Math.min(lastSlotsRef.current.length, updatedSlots.length); i++) {
            if (lastSlotsRef.current[i]?.available !== updatedSlots[i]?.available) {
              changedCount++;
            }
          }
          console.log(`[useSlotAvailability] Update parcial: ${changedCount} slot(s) alterado(s)`);
          
          setSlots(updatedSlots);
          lastSlotsRef.current = updatedSlots;
        } else {
          console.log('[useSlotAvailability] Nenhuma mudança detectada');
        }
      }

      setOccupiedSlots(responseOccupied);
      setHasLoaded(true);

    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        console.log('[useSlotAvailability] Requisição cancelada');
        return;
      }
      console.error('[useSlotAvailability] ERRO na Edge Function:', err);
      setError('Erro ao carregar horários');
      
      // Fallback: carregar direto do banco se Edge Function falhar
      console.log('[useSlotAvailability] Usando FALLBACK direto do banco...');
      await loadSlotsFromDatabase(dateStr, forceFullUpdate);
      setHasLoaded(true);
    } finally {
      setLoading(false);
    }
  }, [selectedDate, serviceDuration, excludeAppointmentId, barbeiroId, tenantId]);

  /**
   * Fallback CORRIGIDO: carregar slots diretamente do banco
   * Usa as MESMAS regras do backend (intervalo de 30min, delay de 0min)
   * Também usa partial updates para evitar re-render completo
   */
  const loadSlotsFromDatabase = useCallback(async (dateStr: string, forceFullUpdate = false) => {
    try {
      console.log('[useSlotAvailability FALLBACK] Iniciando carregamento direto...');
      
      // CRITICAL: Usar timezone de Brasília (igual ao backend)
      const now = new Date();
      const brasilNow = new Date(now.toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }));
      const todayStr = `${brasilNow.getFullYear()}-${String(brasilNow.getMonth() + 1).padStart(2, '0')}-${String(brasilNow.getDate()).padStart(2, '0')}`;
      const isToday = dateStr === todayStr;
      const currentMinutes = brasilNow.getHours() * 60 + brasilNow.getMinutes();
      const minimumAdvanceMinutes = isToday ? currentMinutes + MINIMUM_ADVANCE_MINUTES : 0;

      // Buscar configuração do dia com exceções
      const dateObj = new Date(dateStr + 'T12:00:00');
      const dayOfWeek = dateObj.getDay();

      // Prioridade: 1) Exceção barbeiro, 2) Exceção global, 3) Config barbeiro, 4) Config global
      let sourceData: any = null;
      let configSource = 'padrão global';

      // 1) Exceção do barbeiro
      if (barbeiroId) {
        const { data } = await supabase
          .from('horarios_excepcionais_barbeiro')
          .select('*')
          .eq('barbeiro_id', barbeiroId)
          .eq('data', dateStr)
          .maybeSingle();
        if (data) { sourceData = data; configSource = 'EXCEÇÃO BARBEIRO'; }
      }

       // 2) Exceção da barbearia atual (nunca misturar tenants)
      if (!sourceData) {
        let exceptionQuery = supabase
          .from('horarios_excepcionais')
          .select('*')
          .eq('data', dateStr);
        if (tenantId) exceptionQuery = exceptionQuery.eq('tenant_id', tenantId);
        const { data } = await exceptionQuery.maybeSingle();
        if (data) { sourceData = data; configSource = 'EXCEÇÃO GLOBAL'; }
      }

      // 3) Config padrão do barbeiro
      let barberConfigExplicit = configSource === 'EXCEÇÃO BARBEIRO';
      let unidadeId: string | null = null;
      if (barbeiroId) {
        const { data: barberScope } = await supabase
          .from('barbeiros')
          .select('unidade_id')
          .eq('id', barbeiroId)
          .maybeSingle();
        unidadeId = (barberScope as any)?.unidade_id ?? null;
      }

      let barberDayConfig: any = null;
      if (barbeiroId) {
        const { data } = await supabase
          .from('configuracoes_horario_barbeiro')
          .select('*')
          .eq('barbeiro_id', barbeiroId)
          .eq('dia_semana', dayOfWeek)
          .maybeSingle();
        barberDayConfig = data;
      }

      // 4) Config da unidade (loja)
      const loadUnidadeConfig = async () => {
        if (unidadeId) {
          const { data } = await supabase
            .from('configuracoes_horario_unidade')
            .select('*')
            .eq('unidade_id', unidadeId)
            .eq('dia_semana', dayOfWeek)
            .maybeSingle();
          if (data) return data;
        }
        if (tenantId) {
          const { data } = await supabase
            .from('configuracoes_horario_unidade')
            .select('*')
            .eq('tenant_id', tenantId)
            .eq('dia_semana', dayOfWeek)
            .order('unidade_id', { nullsFirst: false })
            .limit(1)
            .maybeSingle();
          if (data) return data;
        }
        return null;
      };

      const unidadeConfig = await loadUnidadeConfig();

      if (!sourceData) {
        if (unidadeConfig && unidadeConfig.aberto === false) {
          sourceData = unidadeConfig;
          configSource = 'CONFIG UNIDADE (FECHADA)';
        } else if (barberDayConfig && unidadeConfig) {
          const barberUpdated = barberDayConfig.updated_at ? new Date(barberDayConfig.updated_at).getTime() : 0;
          const unitUpdated = unidadeConfig.updated_at ? new Date(unidadeConfig.updated_at).getTime() : 0;

          if (unitUpdated > barberUpdated) {
            sourceData = resolveBarberDayHours(barberDayConfig, unidadeConfig);
            configSource = 'CONFIG UNIDADE (mais recente)';
          } else {
            sourceData = barberDayConfig;
            configSource = 'CONFIG BARBEIRO (mais recente)';
            barberConfigExplicit = true;
          }
        } else if (barberDayConfig && barberDayConfig.aberto !== null) {
          sourceData = barberDayConfig;
          configSource = 'CONFIG BARBEIRO';
          barberConfigExplicit = true;
        } else if (unidadeConfig) {
          sourceData = unidadeConfig;
          configSource = 'CONFIG UNIDADE';
        }
      }

      // 5) Config global legada
      if (!sourceData) {
        const { data } = await supabase
          .from('configuracoes_horario')
          .select('*')
          .eq('dia_semana', dayOfWeek)
          .maybeSingle();
        if (data) { sourceData = data; configSource = 'CONFIG GLOBAL'; }
      }

      const config = sourceData ? {
        aberto: sourceData.aberto ?? true,
        hora_abertura: sourceData.hora_abertura || '09:00',
        hora_fechamento: sourceData.hora_fechamento || '21:00',
        hora_almoco_inicio: sourceData.hora_almoco_inicio,
        hora_almoco_fim: sourceData.hora_almoco_fim,
        delay_entre_servicos: (sourceData as any).delay_entre_servicos || 0,
        slot_interval_minutes: normalizeSlotInterval((sourceData as any).slot_interval_minutes)
      } : {
        aberto: dayOfWeek !== 0,
        hora_abertura: '09:00',
        hora_fechamento: '21:00',
        hora_almoco_inicio: '13:00',
        hora_almoco_fim: '14:00',
        delay_entre_servicos: 0,
        slot_interval_minutes: null as number | null
      };

      console.log(`[useSlotAvailability FALLBACK] Config do dia ${dayOfWeek}: (${configSource})`, `${config.hora_abertura} - ${config.hora_fechamento}`);

      // ISOLAMENTO DE EXPEDIENTE: se a loja estiver fechada naquele dia, permanece fechado
      if (barbeiroId && configSource !== 'CONFIG GLOBAL' && configSource !== 'CONFIG UNIDADE' && configSource !== 'padrão global') {
        let storeData: any = unidadeConfig;
        if (!storeData) {
          const { data: globalData } = await supabase
            .from('configuracoes_horario')
            .select('*')
            .eq('dia_semana', dayOfWeek)
            .maybeSingle();
          storeData = globalData;
        }

        if (storeData && storeData.aberto === false) {
          config.aberto = false;
          console.log('[useSlotAvailability FALLBACK] Barbearia FECHADA');
        }
      }


      if (!config.aberto) {
        console.log('[useSlotAvailability FALLBACK] Dia fechado');
        setSlots([]);
        setOccupiedSlots([]);
        lastSlotsRef.current = [];
        return;
      }

      const OPEN_MINUTES = timeToMinutes(config.hora_abertura);
      const CLOSE_MINUTES = timeToMinutes(config.hora_fechamento);
      const LUNCH_START = config.hora_almoco_inicio ? timeToMinutes(config.hora_almoco_inicio) : null;
      const LUNCH_END = config.hora_almoco_fim ? timeToMinutes(config.hora_almoco_fim) : null;
      const LUNCH_BUFFER_MINUTES = 10;
      const LUNCH_END_WITH_BUFFER = LUNCH_END !== null ? LUNCH_END + LUNCH_BUFFER_MINUTES : null;
      const DELAY_MINUTES = DEFAULT_DELAY_MINUTES;

      // Buscar agendamentos com status bloqueante (filtrado por barbeiro/tenant)
      let scopedBarberIds: string[] = [];
      if (!barbeiroId && tenantId !== undefined) {
        let barbersQuery = supabase
          .from('barbeiros')
          .select('id')
          .eq('ativo', true);

        if (tenantId === null) {
          barbersQuery = barbersQuery.is('tenant_id', null);
        } else {
          barbersQuery = barbersQuery.eq('tenant_id', tenantId);
        }

        const { data: scopedBarbers } = await barbersQuery;
        scopedBarberIds = (scopedBarbers || []).map((b: { id: string }) => b.id);
      }

      let aptQuery = supabase
        .from('agendamentos')
        .select('id, hora, duracao, status')
        .eq('data', dateStr)
        .in('status', ['pending', 'confirmed', 'completed']);

      if (barbeiroId) {
        aptQuery = aptQuery.eq('barbeiro_id', barbeiroId);
      } else if (tenantId !== undefined) {
        if (scopedBarberIds.length > 0) {
          aptQuery = aptQuery.in('barbeiro_id', scopedBarberIds);
        } else {
          aptQuery = aptQuery.eq('id', '__no_rows__');
        }
      }

      const { data: appointments, error: aptError } = await aptQuery;

      if (aptError) throw aptError;

      // Buscar pending_bookings não expirados (filtrado por barbeiro/tenant)
      let pbQuery = supabase
        .from('pending_bookings')
        .select('id, hora, duracao, expires_at')
        .eq('data', dateStr)
        .gt('expires_at', now.toISOString());

      if (barbeiroId) {
        pbQuery = pbQuery.eq('barbeiro_id', barbeiroId);
      } else if (tenantId !== undefined) {
        if (scopedBarberIds.length > 0) {
          pbQuery = pbQuery.in('barbeiro_id', scopedBarberIds);
        } else {
          pbQuery = pbQuery.eq('id', '__no_rows__');
        }
      }

      const { data: pendingBookings } = await pbQuery;

      // Processar slots ocupados
      const allOccupied: OccupiedSlot[] = [
        ...(appointments || []).map(apt => {
          const startMinutes = timeToMinutes(apt.hora);
          const endMinutes = startMinutes + apt.duracao;
          return {
            hora: apt.hora,
            duracao: apt.duracao,
            status: apt.status,
            source: 'agendamento' as const,
            fim: minutesToTime(endMinutes),
            fimComDelay: minutesToTime(endMinutes + DELAY_MINUTES)
          };
        }),
        ...(pendingBookings || []).map(pb => {
          const startMinutes = timeToMinutes(pb.hora);
          const endMinutes = startMinutes + pb.duracao;
          return {
            hora: pb.hora,
            duracao: pb.duracao,
            status: 'pending_booking',
            source: 'pending_booking' as const,
            fim: minutesToTime(endMinutes),
            fimComDelay: minutesToTime(endMinutes + DELAY_MINUTES)
          };
        })
      ];

      // Intervalo da grade: 1) config do profissional 2) config da barbearia 3) 30 min
      let tenantSlotInterval: number | null = null;
      if (tenantId) {
        const { data: tenantConfig } = await supabase
          .from('tenants')
          .select('slot_interval_minutes')
          .eq('id', tenantId)
          .maybeSingle();
        tenantSlotInterval = normalizeSlotInterval((tenantConfig as any)?.slot_interval_minutes);
      }
      const dynamicSlotInterval =
        normalizeSlotInterval(config.slot_interval_minutes) ?? tenantSlotInterval ?? 30;
      const generatedSlots: TimeSlot[] = [];

      for (let slotStartMinutes = OPEN_MINUTES; slotStartMinutes < CLOSE_MINUTES; slotStartMinutes += dynamicSlotInterval) {
        const timeStr = minutesToTime(slotStartMinutes);
        const slotEndMinutes = slotStartMinutes + serviceDuration;

        // 1. Verificar se cabe antes do fechamento
        if (slotEndMinutes > CLOSE_MINUTES) continue;

        // 2. Verificar almoço - sobreposição: slotStart < LUNCH_END E slotEnd > LUNCH_START
        if (LUNCH_START !== null && LUNCH_END_WITH_BUFFER !== null) {
          if (slotStartMinutes < LUNCH_END_WITH_BUFFER && slotEndMinutes > LUNCH_START) continue;
        }

        // 3. Verificar antecedência mínima
        if (isToday && slotStartMinutes < minimumAdvanceMinutes) {
          generatedSlots.push({ time: timeStr, available: false, blockedReason: 'minimum_advance' });
          continue;
        }

        // 4. Verificar conflitos (MESMA LÓGICA DO BACKEND)
        let isBlocked = false;
        for (const occupied of allOccupied) {
          const occStartMinutes = timeToMinutes(occupied.hora);
          const occEndMinutes = occStartMinutes + occupied.duracao;
          const occEndWithDelayMinutes = occEndMinutes + DELAY_MINUTES;

          // Conflito: novo slot começa antes do fim+delay E termina depois do início
          const hasConflict = (slotStartMinutes < occEndWithDelayMinutes) && (slotEndMinutes > occStartMinutes);

          if (hasConflict) {
            isBlocked = true;
            break;
          }
        }

        generatedSlots.push({
          time: timeStr,
          available: !isBlocked,
          blockedReason: isBlocked ? 'occupied' : undefined
        });
      }

      // ============================================
      // PARTIAL UPDATE: Atualizar apenas slots que mudaram
      // ============================================
      if (isInitialLoadRef.current || forceFullUpdate || lastSlotsRef.current.length === 0) {
        console.log('[useSlotAvailability FALLBACK] Load completo:', generatedSlots.length, 'slots');
        setSlots(generatedSlots);
        lastSlotsRef.current = generatedSlots;
        isInitialLoadRef.current = false;
      } else {
        const updatedSlots = applyPartialUpdate(lastSlotsRef.current, generatedSlots);
        if (updatedSlots) {
          console.log('[useSlotAvailability FALLBACK] Update parcial aplicado');
          setSlots(updatedSlots);
          lastSlotsRef.current = updatedSlots;
        }
      }

      setOccupiedSlots(allOccupied);

    } catch (err) {
      console.error('[useSlotAvailability FALLBACK] Erro:', err);
      setError('Erro ao carregar horários');
    }
  }, [serviceDuration, barbeiroId, tenantId]);

  /**
   * Configurar listeners em tempo real e polling
   * Usa partial updates para evitar scroll jump
   */
  useEffect(() => {
    if (!selectedDate || serviceDuration <= 0 || !barbeiroId) return;

    const dateStr = format(selectedDate, 'yyyy-MM-dd');

    // Reset initial load flag quando data muda
    isInitialLoadRef.current = true;
    lastSlotsRef.current = [];

    // Limpar canal anterior
    if (channelRef.current) {
      supabase.removeChannel(channelRef.current);
    }

    // Limpar polling anterior
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
    }

    // Carregar slots inicialmente (full load)
    loadSlots(true);

    // Configurar canal de realtime - usa partial updates
    const channelName = `slot-availability-${dateStr}-${Date.now()}`;
    
    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'agendamentos',
          filter: `data=eq.${dateStr}`
        },
        (payload) => {
          console.log('[Realtime] Mudança em agendamentos:', payload.eventType, '(partial update)');
          // Partial update - não força reload completo
          loadSlots(false);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'pending_bookings',
          filter: `data=eq.${dateStr}`
        },
        (payload) => {
          console.log('[Realtime] Mudança em pending_bookings:', payload.eventType, '(partial update)');
          // Partial update - não força reload completo
          loadSlots(false);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'configuracoes_horario_unidade'
        },
        (payload) => {
          console.log('[Realtime] Mudança em configuracoes_horario_unidade:', payload.eventType);
          loadSlots(true);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'configuracoes_horario_barbeiro'
        },
        (payload) => {
          console.log('[Realtime] Mudança em configuracoes_horario_barbeiro:', payload.eventType);
          loadSlots(true);
        }
      )
      .subscribe((status) => {
        console.log(`[Realtime] Status do canal:`, status);
      });

    channelRef.current = channel;

    // Polling de backup (a cada 30 segundos) - silencioso, sem spinner
    pollIntervalRef.current = setInterval(() => {
      loadSlots(false);
    }, 30000);

    // Recarregar imediatamente ao retornar à aba/janela (ex: barbeiro alterou no outro app)
    const handleWindowFocus = () => {
      loadSlots(true);
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        loadSlots(true);
      }
    };
    window.addEventListener('focus', handleWindowFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('focus', handleWindowFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
    };
   }, [selectedDateKey, serviceDuration, barbeiroId, loadSlots]);

  /**
   * Função para forçar recarga completa dos slots
   * Usado quando o usuário quer atualizar manualmente
   */
  const refreshSlots = useCallback(() => {
    loadSlots(true);
  }, [loadSlots]);

  /**
   * Função para verificar se um horário específico está disponível
   * Faz uma verificação DIRETA no banco (double-check)
   */
  const verifySlotAvailability = useCallback(async (time: string): Promise<{
    available: boolean;
    message?: string | undefined;
  }> => {
    if (!selectedDate) {
      return { available: false, message: 'Data não selecionada' };
    }

    if (!barbeiroId) {
      return { available: false, message: 'Selecione um profissional antes de continuar.' };
    }

    const dateStr = format(selectedDate, 'yyyy-MM-dd');
    const slotStartMinutes = timeToMinutes(time);
    const slotEndMinutes = slotStartMinutes + serviceDuration;

    console.log(`[verifySlotAvailability] Verificando ${dateStr} ${time} (${minutesToTime(slotStartMinutes)}-${minutesToTime(slotEndMinutes)})`);

    try {
      // Buscar configuração do dia para pegar o delay (hierarquia: barbeiro > global)
      const dateObj = new Date(dateStr + 'T12:00:00');
      const dayOfWeek = dateObj.getDay();

      let delayConfig: any = null;

      // Config do barbeiro primeiro
      if (barbeiroId) {
        const { data } = await supabase
          .from('configuracoes_horario_barbeiro')
          .select('delay_entre_servicos')
          .eq('barbeiro_id', barbeiroId)
          .eq('dia_semana', dayOfWeek)
          .maybeSingle();
        if (data) delayConfig = data;
      }

      // Fallback para config da unidade
      if (!delayConfig && tenantId) {
        const { data } = await supabase
          .from('configuracoes_horario_unidade')
          .select('delay_entre_servicos')
          .eq('tenant_id', tenantId)
          .eq('dia_semana', dayOfWeek)
          .order('unidade_id', { nullsFirst: false })
          .limit(1)
          .maybeSingle();
        if (data) delayConfig = data;
      }

      // Fallback para config global
      if (!delayConfig) {
        const { data } = await supabase
          .from('configuracoes_horario')
          .select('delay_entre_servicos')
          .eq('dia_semana', dayOfWeek)
          .maybeSingle();
        if (data) delayConfig = data;
      }

      const DELAY_MINUTES = 0; // Regra global Dub: sem intervalo artificial entre serviços

      // Buscar agendamentos com status bloqueante (filtrado por barbeiro)
      let query = supabase
        .from('agendamentos')
        .select('id, hora, duracao, status')
        .eq('data', dateStr)
        .in('status', ['pending', 'confirmed', 'completed']);

      if (barbeiroId) {
        query = query.eq('barbeiro_id', barbeiroId);
      }

      if (excludeAppointmentId) {
        query = query.neq('id', excludeAppointmentId);
      }

      const { data: appointments, error } = await query;

      if (error) {
        console.error('[verifySlotAvailability] Erro:', error);
        return { available: false, message: 'Erro ao verificar disponibilidade' };
      }

      // Verificar conflitos com agendamentos
      for (const apt of appointments || []) {
        const aptStartMinutes = timeToMinutes(apt.hora);
        const aptEndMinutes = aptStartMinutes + apt.duracao;
        const aptEndWithDelayMinutes = aptEndMinutes + DELAY_MINUTES;

        const hasConflict = (slotStartMinutes < aptEndWithDelayMinutes) && (slotEndMinutes > aptStartMinutes);

        if (hasConflict) {
          console.log(`[verifySlotAvailability] ❌ CONFLITO com ${apt.hora} (${apt.status})`);
          return {
            available: false,
            message: 'Este horário já foi reservado. Por favor, escolha outro.'
          };
        }
      }

      // Verificar pending_bookings (filtrado por barbeiro)
      let pbQuery2 = supabase
        .from('pending_bookings')
        .select('id, hora, duracao')
        .eq('data', dateStr)
        .gt('expires_at', new Date().toISOString());
      if (barbeiroId) pbQuery2 = pbQuery2.eq('barbeiro_id', barbeiroId);

      const { data: pendingBookings } = await pbQuery2;

      for (const pb of pendingBookings || []) {
        const pbStartMinutes = timeToMinutes(pb.hora);
        const pbEndMinutes = pbStartMinutes + pb.duracao;
        const pbEndWithDelayMinutes = pbEndMinutes + DELAY_MINUTES;

        const hasConflict = (slotStartMinutes < pbEndWithDelayMinutes) && (slotEndMinutes > pbStartMinutes);

        if (hasConflict) {
          console.log(`[verifySlotAvailability] ❌ CONFLITO com pending_booking ${pb.hora}`);
          return {
            available: false,
            message: 'Este horário está temporariamente reservado. Tente outro horário.'
          };
        }
      }

      console.log(`[verifySlotAvailability] ✅ Horário DISPONÍVEL`);
      return { available: true };

    } catch (err) {
      console.error('[verifySlotAvailability] Erro geral:', err);
      return { available: false, message: 'Erro ao verificar disponibilidade' };
    }
  }, [selectedDate, serviceDuration, excludeAppointmentId, barbeiroId]);

  // ============================================
  // FILTRO CLIENT-SIDE DE ANTECEDÊNCIA MÍNIMA
  // Re-renderiza a cada 30s para que horários passados sumam em tempo real
  // (independente da latência do backend/polling).
  // ============================================
  const enforcedSlots = (() => {
    if (!selectedDate) return slots;
    const dateStr = format(selectedDate, 'yyyy-MM-dd');
    const brasilNow = new Date(new Date(nowTick).toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }));
    const todayStr = `${brasilNow.getFullYear()}-${String(brasilNow.getMonth() + 1).padStart(2, '0')}-${String(brasilNow.getDate()).padStart(2, '0')}`;
    if (dateStr !== todayStr) return slots;
    const currentMinutes = brasilNow.getHours() * 60 + brasilNow.getMinutes();
    const minMinutes = currentMinutes + MINIMUM_ADVANCE_MINUTES;
    return slots.map(s =>
      s.available && timeToMinutes(s.time) < minMinutes
        ? { ...s, available: false, blockedReason: 'minimum_advance' as const }
        : s
    );
  })();

  return {
    slots: enforcedSlots,
    loading,
    hasLoaded,
    error,
    occupiedSlots,
    refreshSlots,
    verifySlotAvailability
  };
}

