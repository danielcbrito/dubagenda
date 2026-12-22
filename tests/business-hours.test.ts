import { describe, test } from 'node:test';
import { deepStrictEqual as equal } from 'node:assert';
import { resolveBarberDayHours } from '../src/lib/business-hours';

describe('horário efetivo do profissional na grade', () => {
  const barber = { aberto: true, hora_abertura: '09:30', hora_fechamento: '20:00', hora_almoco_inicio: '13:30', hora_almoco_fim: '14:30', updated_at: '2026-08-02T22:16:37Z' };
  const unit = { aberto: true, hora_abertura: '09:20:00', hora_fechamento: '20:00:00', hora_almoco_inicio: null, hora_almoco_fim: null, updated_at: '2026-12-01T16:51:16Z' };

  test('unidade mais recente sem almoço mantém o almoço do profissional', () => {
    const resolved = resolveBarberDayHours(barber, unit);
    equal([resolved.hora_abertura, resolved.hora_almoco_inicio, resolved.hora_almoco_fim], ['09:20:00', '13:30', '14:30']);
  });
  test('unidade mais recente com almoço próprio usa o almoço da unidade', () => {
    const resolved = resolveBarberDayHours(barber, { ...unit, hora_almoco_inicio: '12:00', hora_almoco_fim: '13:00' });
    equal([resolved.hora_almoco_inicio, resolved.hora_almoco_fim], ['12:00', '13:00']);
  });
  test('unidade mais antiga ou ausente não altera o horário do profissional', () => {
    equal(resolveBarberDayHours(barber, null), barber);
    equal(resolveBarberDayHours(barber, { ...unit, updated_at: '2026-01-01T00:00:00Z' }), barber);
  });
});
