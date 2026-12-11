// node test.js — comprueba la lógica de progresión, descansos y exportación
import assert from 'node:assert/strict';
import { topReps, restSeconds, suggestion, bestPerDay, sessionsPerDay, toCSV, mergeSets, isTimed } from './logic.js';
import { SESIONES } from './data.js';

assert.equal(topReps('6-10'), 10);
assert.equal(topReps('10-12 /pierna'), 12);
assert.equal(topReps('hasta RIR 1-2'), null);
assert.equal(topReps('30-45" /lado'), null);
assert.equal(restSeconds("2-3'"), 120);
assert.equal(restSeconds('90"'), 90);
assert.equal(restSeconds('-'), 0);
assert.ok(isTimed({ reps: "15'" }) && isTimed({ reps: "15'+" }) && !isTimed({ reps: '8-12' }));

const ex = { n: 'Prensa', series: 3, reps: '10-12' };
const s = (date, kg, reps, extra = {}) => ({ id: Math.random(), date, session: 'PiH', ex: 'Prensa', kg, reps, rir: 2, ...extra });
// Todas las series en el tope -> subir 2,5 kg
let sg = suggestion([s('2026-12-07', 100, 12), s('2026-12-07', 100, 12), s('2026-12-07', 100, 12)], ex, '2026-12-14');
assert.deepEqual([sg.up, sg.kg, sg.reps], [true, 102.5, 10]);
// Una serie por debajo -> mismo peso
sg = suggestion([s('2026-12-07', 100, 12), s('2026-12-07', 100, 12), s('2026-12-07', 100, 10)], ex, '2026-12-14');
assert.deepEqual([sg.up, sg.kg, sg.reps], [false, 100, 12]);
// Solo cuenta la última sesión, y nunca la de hoy
sg = suggestion([s('2026-12-03', 90, 12), s('2026-12-07', 100, 10), s('2026-12-14', 120, 12)], ex, '2026-12-14');
assert.equal(sg.lastDate, '2026-12-07');
assert.equal(suggestion([], ex, '2026-12-14'), null);

const sets = [s('2026-12-07', 100, 12), s('2026-12-07', 105, 8, { note: 'pesado' }),
  { id: 'c', date: '2026-12-07', session: 'PiH', ex: 'Caminata en cuesta', kg: null, reps: null, min: 15 }];
const best = bestPerDay(sets);
assert.equal(best.length, 1);
// 100×12 (1RM est. 140) gana a 105×8 (133)
assert.deepEqual([best[0].kg, best[0].reps, best[0].series, best[0].note], [100, 12, 2, 'pesado']);
assert.deepEqual(sessionsPerDay(sets), [{ date: '2026-12-07', day: 'Lunes', session: 'PiH', min: 15 }]);
assert.equal(toCSV(['a', 'b'], [[82.5, 'x;y']]), '﻿a;b\r\n82,5;"x;y"\r\n');
assert.equal(mergeSets(sets, [sets[0], { id: 'n', date: '2026-12-08', ex: 'X' }, { foo: 1 }]).length, 4);

// Los datos de la rutina están completos
assert.ok(SESIONES.length === 9 && SESIONES.every((x) => x.ejercicios.length && x.code));
console.log('OK: todas las comprobaciones pasan');
