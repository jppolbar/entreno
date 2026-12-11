// Cálculos sin dependencias del navegador (se prueban con `node test.js`).

export const e1rm = (kg, reps) => (kg > 0 && reps > 0 ? kg * (1 + reps / 30) : null);

// Tope del rango de repeticiones: '6-10' -> 10, '10-12 /pierna' -> 12, 'hasta RIR 1-2' -> null
export function topReps(reps) {
  const s = String(reps);
  if (/RIR/i.test(s) || /["']/.test(s)) return null;
  const m = s.match(/(\d+)\s*-\s*(\d+)/) || s.match(/^\s*(\d+)\s*$/);
  return m ? Number(m[2] ?? m[1]) : null;
}

// Descanso en segundos: "2-3'" -> 120 (el mínimo), '90"' -> 90, '-' -> 0
export function restSeconds(desc) {
  const s = String(desc);
  let m = s.match(/(\d+)(?:\s*-\s*\d+)?\s*'/);
  if (m) return Number(m[1]) * 60;
  m = s.match(/(\d+)(?:\s*-\s*\d+)?\s*"/);
  return m ? Number(m[1]) : 0;
}

// Ejercicios que se apuntan en minutos (cardio, movilidad)
export const isTimed = (ex) => /'\+?\s*$/.test(String(ex.reps).trim());
export const isCardio = (name) => /caminata|carrera|comba/i.test(name);

// Qué peso proponer hoy, según la última sesión anterior de ese ejercicio (doble progresión)
export function suggestion(sets, ex, today, step = 2.5) {
  const prev = sets.filter((s) => s.ex === ex.n && s.date < today && s.kg != null && s.reps != null);
  if (!prev.length) return null;
  const lastDate = prev.reduce((a, s) => (s.date > a ? s.date : a), '');
  const last = prev.filter((s) => s.date === lastDate);
  const kg = Math.max(...last.map((s) => s.kg));
  const work = last.filter((s) => s.kg === kg);
  const top = topReps(ex.reps);
  const series = Number(ex.series) || 1;
  const up = kg > 0 && top != null && work.length >= series && work.every((s) => s.reps >= top);
  const low = Number(String(ex.reps).match(/^\s*(\d+)\s*-/)?.[1]) || null; // al subir peso, vuelve al mínimo del rango
  return { lastDate, last, kg: up ? kg + step : kg, reps: up ? low : Math.max(...work.map((s) => s.reps)), up };
}

// Mejor serie por día y ejercicio, con el formato de la hoja Cargas del Excel
export function bestPerDay(sets) {
  const groups = new Map();
  for (const s of sets) {
    if (s.min != null) continue;
    const k = s.date + '|' + s.ex;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(s);
  }
  const score = (s) => e1rm(s.kg, s.reps) ?? s.reps ?? 0;
  return [...groups.values()]
    .map((g) => {
      const b = g.reduce((a, s) => (score(s) > score(a) ? s : a));
      return { date: b.date, session: b.session, ex: b.ex, kg: b.kg, reps: b.reps, series: g.length,
        rir: b.rir, e1rm: e1rm(b.kg, b.reps), note: g.map((s) => s.note).filter(Boolean).join(' · ') };
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.ex.localeCompare(b.ex));
}

const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
export const fmtDate = (iso) => iso.split('-').reverse().join('/');
export const weekday = (iso) => new Date(iso + 'T12:00:00').getDay();

// Una fila por día, con el formato de la hoja Sesiones del Excel
export function sessionsPerDay(sets) {
  const days = new Map();
  for (const s of sets) {
    const d = days.get(s.date) ?? { date: s.date, sessions: new Map(), min: 0 };
    d.sessions.set(s.session, (d.sessions.get(s.session) ?? 0) + 1);
    if (s.min != null && isCardio(s.ex)) d.min += s.min;
    days.set(s.date, d);
  }
  return [...days.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => ({ date: d.date, day: DIAS[weekday(d.date)],
      session: [...d.sessions.entries()].sort((a, b) => b[1] - a[1])[0][0], min: d.min || null }));
}

// CSV para Excel en español: separador ';', coma decimal y BOM para los acentos
export function toCSV(header, rows) {
  const cell = (v) => {
    if (v == null) return '';
    if (typeof v === 'number') return String(Math.round(v * 10) / 10).replace('.', ',');
    const s = String(v);
    return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  return '﻿' + [header, ...rows].map((r) => r.map(cell).join(';')).join('\r\n') + '\r\n';
}

// Une una copia de seguridad con los datos actuales sin duplicar (por id)
export function mergeSets(current, incoming) {
  const ids = new Set(current.map((s) => s.id));
  return [...current, ...incoming.filter((s) => s && s.id && s.date && s.ex && !ids.has(s.id))];
}
