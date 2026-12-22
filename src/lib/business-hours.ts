export interface DayHours {
  aberto?: boolean | null;
  hora_abertura?: string | null;
  hora_fechamento?: string | null;
  hora_almoco_inicio?: string | null;
  hora_almoco_fim?: string | null;
  updated_at?: string | null;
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
    hora_almoco_inicio: unitHasLunch ? unit.hora_almoco_inicio : barber.hora_almoco_inicio ?? null,
    hora_almoco_fim: unitHasLunch ? unit.hora_almoco_fim : barber.hora_almoco_fim ?? null,
  };
}
