export interface DayHours {
  aberto?: boolean | null | undefined;
  hora_abertura?: string | null | undefined;
  hora_fechamento?: string | null | undefined;
  hora_almoco_inicio?: string | null | undefined;
  hora_almoco_fim?: string | null | undefined;
  updated_at?: string | null | undefined;
  [key: string]: unknown;
}

const stamp = (value?: string | null) => (value ? new Date(value).getTime() || 0 : 0);

/**
 * Horário efetivo do profissional num dia, igual à grade exibida ao cliente:
 * a unidade só vence quando foi alterada depois do horário pessoal, e mesmo
 * assim o almoço pessoal é mantido quando a unidade não define almoço.
 */
export function resolveBarberDayHours<T extends DayHours>(barber: T, unit: DayHours | null | undefined): DayHours {
  if (!unit || stamp(unit.updated_at) <= stamp(barber.updated_at)) return barber;
  const unitHasLunch = Boolean(unit.hora_almoco_inicio && unit.hora_almoco_fim);
  return {
    ...unit,
    hora_almoco_inicio: unitHasLunch ? unit.hora_almoco_inicio ?? null : barber.hora_almoco_inicio ?? null,
    hora_almoco_fim: unitHasLunch ? unit.hora_almoco_fim ?? null : barber.hora_almoco_fim ?? null,
  };
}
