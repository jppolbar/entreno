import { SESIONES } from './data.js';
import { restSeconds, isTimed, suggestion, bestPerDay, sessionsPerDay,
  toCSV, mergeSets, fmtDate, weekday } from './logic.js';

// ---------- datos (solo en este móvil) ----------
const KEY = 'gym.sets.v1';
let sets = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } })();
const LIMIT = 5e6; // caracteres aprox. que Chrome permite por web en localStorage
const SAVE_FAIL = 'No se ha podido guardar: el almacenamiento del navegador está lleno o bloqueado.\n\n' +
  'Ve a Datos → Guardar copia y avísame para ampliar la app. Lo último que apuntaste NO se ha guardado.';
// Guarda y devuelve false si el navegador no lo permite (lleno, modo privado…), para no perder datos sin avisar
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(sets)); return true; } catch { return false; }
}
// Cambia los datos y los guarda; si no se puede guardar, deshace el cambio y avisa
function commit(next) {
  const prev = sets;
  sets = next;
  if (save()) return true;
  sets = prev;
  alert(SAVE_FAIL);
  return false;
}
const usedPct = () => Math.round(((localStorage.getItem(KEY) || '').length / LIMIT) * 100);
navigator.storage?.persist?.(); // pide al navegador que no borre los datos si falta espacio

const isoToday = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const forDay = (iso) => { const i = SESIONES.findIndex((s) => s.dia === weekday(iso)); return i < 0 ? null : i; };
const LETRA = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v) => { const n = Number(String(v).replace(',', '.').trim()); return v === '' || Number.isNaN(n) ? null : n; };
const kgTxt = (n) => (n == null ? '' : String(Math.round(n * 100) / 100).replace('.', ','));

const st = { tab: 'hoy', date: isoToday(), sel: forDay(isoToday()), open: null, histOpen: null };
const $ = (s) => document.querySelector(s);
const main = $('#main');

// ---------- pestaña Hoy ----------
function viewHoy() {
  const chips = SESIONES.map((s, i) => {
    const lbl = s.dia != null ? `${LETRA[s.dia]} · ${s.code}` : s.code;
    const cls = ['chip', i === st.sel && 'on', s.dia === weekday(isoToday()) && 'hoy'].filter(Boolean).join(' ');
    return `<button class="${cls}" data-sel="${i}">${esc(lbl)}</button>`;
  }).join('');
  if (st.sel == null) {
    return `<div class="chips">${chips}</div><h2>Domingo: descanso 😴</h2>
      <p class="muted">Si hoy entrenas, elige la sesión arriba.</p>`;
  }
  const ses = SESIONES[st.sel];
  const cards = ses.ejercicios.map((ex, i) => card(ses, ex, i)).join('');
  const pct = usedPct();
  const aviso = pct >= 80 ? `<div class="sug warn">⚠️ Almacenamiento al ${pct}%: ve a Datos, guarda una copia y avísame.</div>` : '';
  return `${aviso}<div class="chips">${chips}</div>
    <h2>${esc(ses.nombre)}</h2><div class="muted">${esc(ses.dur)} · ${fmtDate(st.date)}</div>${cards}`;
}

function card(ses, ex, i) {
  const timed = isTimed(ex);
  const done = sets.filter((s) => s.date === st.date && s.ex === ex.n && s.session === ses.code);
  const series = Number(ex.series) || 0;
  const badge = timed ? (done.length ? '✓' : '') : `${done.length}/${series || '–'}`;
  const full = timed ? done.length > 0 : series && done.length >= series;
  const meta = [series && `${series}×${ex.reps}`, !series && ex.reps, ex.desc && ex.desc !== '-' && `desc. ${ex.desc}`,
    ex.rir && ex.rir !== '-' && `RIR ${ex.rir}`].filter(Boolean).join(' · ');
  const isOpen = st.open === i;
  let body = '';
  if (isOpen) {
    const list = done.map((s) => `<li><span>${timed ? `${s.min} min` : `${kgTxt(s.kg)} kg × ${s.reps}${s.rir != null ? ` · RIR ${s.rir}` : ''}`}${s.note ? ` · ${esc(s.note)}` : ''}</span>
      <button class="x" data-del="${esc(s.id)}" aria-label="Borrar serie">✕</button></li>`).join('');
    const img = ex.img ? `<p><a href="${esc(ex.img)}" target="_blank" rel="noopener">📷 Ver imagen del ejercicio</a></p>` : '';
    if (timed) {
      body = `<label>Minutos<input class="n" id="f-min" inputmode="numeric" value="${esc(String(ex.reps).match(/\d+/)?.[0] ?? '')}"></label>
        <button class="btn" data-add="${i}">Apuntar</button><ul class="sets">${list}</ul>${img}`;
    } else {
      const sg = suggestion(sets, ex, st.date);
      const lastToday = done[done.length - 1];
      const kg = lastToday?.kg ?? sg?.kg ?? '';
      const reps = lastToday?.reps ?? sg?.reps ?? '';
      const sgTxt = !sg ? '<div class="sug">Primera vez: elige un peso con el que llegues al RIR indicado.</div>'
        : `<div class="sug ${sg.up ? 'up' : ''}">Última (${fmtDate(sg.lastDate)}): ${sg.last.map((s) => `${kgTxt(s.kg)}×${s.reps}`).join(', ')}<br>
          ${sg.up ? `💪 Llegaste al tope de reps: <b>prueba ${kgTxt(sg.kg)} kg</b>` : `Repite <b>${kgTxt(sg.kg)} kg</b> e intenta sumar 1 rep`}</div>`;
      body = `${sgTxt}<div class="row">
          <label>Peso (kg)<input class="n" id="f-kg" inputmode="decimal" value="${esc(kgTxt(kg === '' ? null : kg))}"></label>
          <label>Reps<input class="n" id="f-reps" inputmode="numeric" value="${esc(reps)}"></label>
          <label>RIR<input class="n" id="f-rir" inputmode="numeric" value="${esc(lastToday?.rir ?? '')}"></label></div>
        <input class="t" id="f-note" placeholder="Nota (opcional): goma roja, pies elevados…">
        <button class="btn" data-add="${i}">Añadir serie</button><ul class="sets">${list}</ul>${img}`;
    }
    body = `<div class="body">${body}</div>`;
  }
  return `<div class="card"><div class="head" data-toggle="${i}"><b>${i + 1}. ${esc(ex.n)}</b>
    <span class="badge ${full ? 'done' : ''}">${badge}</span>
    <span class="muted">${esc(meta)}</span><span></span>${ex.nota ? `<span class="muted">${esc(ex.nota)}</span>` : ''}</div>${body}</div>`;
}

function addSet(i) {
  const ses = SESIONES[st.sel];
  const ex = ses.ejercicios[i];
  const base = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), date: st.date, session: ses.code, ex: ex.n, ts: Date.now() };
  if (isTimed(ex)) {
    const min = num($('#f-min').value);
    if (min == null || min <= 0 || min > 600) return alert('Pon los minutos (1-600).');
    if (!commit([...sets, { ...base, kg: null, reps: null, rir: null, min, note: '' }])) return;
  } else {
    const kg = num($('#f-kg').value), reps = num($('#f-reps').value), rir = num($('#f-rir').value);
    if (kg == null || kg < 0 || kg > 1000) return alert('Pon el peso en kg (0 si es sin peso o con goma).');
    if (reps == null || reps < 1 || reps > 200 || !Number.isInteger(reps)) return alert('Pon las repeticiones (número entero).');
    if (rir != null && (rir < 0 || rir > 10)) return alert('El RIR va de 0 a 10.');
    if (!commit([...sets, { ...base, kg, reps, rir, min: null, note: $('#f-note').value.trim() }])) return;
    startTimer(restSeconds(ex.desc), ex.n);
  }
  render();
}

// ---------- temporizador de descanso ----------
let tEnd = 0, tInt = null, audio = null;
function startTimer(sec, name) {
  if (!sec) return;
  tEnd = Date.now() + sec * 1000;
  $('#tname').textContent = 'Descanso · ' + name;
  $('#timer').className = 'on';
  audio ??= window.AudioContext ? new AudioContext() : null; // creado en el clic: el navegador lo permite
  clearInterval(tInt);
  tInt = setInterval(tick, 250);
  tick();
}
function tick() {
  const left = Math.max(0, Math.round((tEnd - Date.now()) / 1000));
  $('#tleft').textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  if (left === 0) {
    clearInterval(tInt);
    $('#timer').className = 'on end';
    $('#tname').textContent = '¡A por la siguiente serie!';
    navigator.vibrate?.([300, 150, 300]);
    if (audio) { const o = audio.createOscillator(); o.connect(audio.destination); o.frequency.value = 880; o.start(); o.stop(audio.currentTime + 0.4); }
  }
}
$('#tplus').onclick = () => { tEnd = Math.max(tEnd, Date.now()) + 15000; $('#timer').className = 'on'; clearInterval(tInt); tInt = setInterval(tick, 250); tick(); };
$('#tstop').onclick = () => { clearInterval(tInt); $('#timer').className = ''; };

// ---------- pestaña Historial ----------
function viewHist() {
  const month = isoToday().slice(0, 7);
  const days = sessionsPerDay(sets);
  const mDays = days.filter((d) => d.date.startsWith(month));
  const mins = mDays.reduce((a, d) => a + (d.min || 0), 0);
  const byEx = new Map();
  for (const b of bestPerDay(sets)) {
    const e = byEx.get(b.ex) ?? { ex: b.ex, best: 0, kg: 0, last: '', rows: [] };
    e.best = Math.max(e.best, b.e1rm ?? 0); e.kg = Math.max(e.kg, b.kg ?? 0);
    e.last = b.date > e.last ? b.date : e.last;
    e.rows.push(b);
    byEx.set(b.ex, e);
  }
  const list = [...byEx.values()].sort((a, b) => b.last.localeCompare(a.last)).map((e) => {
    const open = st.histOpen === e.ex;
    const detail = open ? `<table>${e.rows.slice().reverse().slice(0, 12).map((r) => {
      const all = sets.filter((s) => s.date === r.date && s.ex === e.ex && s.min == null).map((s) => `${kgTxt(s.kg)}×${s.reps}`).join(', ');
      return `<tr><td>${fmtDate(r.date)}</td><td>${all}</td><td>${r.e1rm ? kgTxt(Math.round(r.e1rm * 10) / 10) : ''}</td></tr>`;
    }).join('')}</table>` : '';
    return `<div class="card"><div class="head" data-hist="${esc(e.ex)}"><b>${esc(e.ex)}</b><span class="muted">${fmtDate(e.last)}</span>
      <span class="muted">Mejor 1RM est. ${e.best ? kgTxt(Math.round(e.best * 10) / 10) + ' kg' : '–'} · Máx. ${kgTxt(e.kg)} kg</span></div>
      ${open ? `<div class="body">${detail}</div>` : ''}</div>`;
  }).join('');
  return `<div class="stat"><div><b>${mDays.length}</b>sesiones este mes</div><div><b>${mins}</b>min cardio este mes</div></div>
    <h2>Ejercicios</h2>${list || '<p class="muted">Aún no hay series apuntadas.</p>'}`;
}

// ---------- pestaña Datos ----------
function viewDatos() {
  const days = new Set(sets.map((s) => s.date)).size;
  const pct = usedPct();
  return `<div class="sug ${pct >= 80 ? 'warn' : ''}">Espacio usado: <b>${pct}%</b>${pct >= 80 ? ' — queda poco: guarda una copia y avísame para ampliarlo.' : ''}</div>
    <p class="muted">Tienes <b>${sets.length}</b> registros de <b>${days}</b> días. Los datos se guardan <b>solo en este móvil</b>:
    haz una copia de seguridad de vez en cuando (y antes de cambiar de móvil o borrar datos del navegador).</p>
    <h2>Pasar al Excel</h2>
    <p class="muted">CSV con las mismas columnas que tus hojas Cargas y Sesiones: ábrelo y copia las filas.</p>
    <button class="btn" data-exp="cargas">Exportar Cargas (CSV)</button>
    <button class="btn" data-exp="sesiones">Exportar Sesiones (CSV)</button>
    <h2>Copia de seguridad</h2>
    <button class="btn sec" data-exp="backup">Guardar copia (JSON)</button>
    <label class="btn sec" style="text-align:center">Restaurar copia<input type="file" id="imp" accept=".json,application/json" hidden></label>
    <p class="muted">Restaurar añade los registros que falten; no borra nada.</p>`;
}

function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function exportar(kind) {
  const stamp = isoToday();
  if (kind === 'backup') return download(`entreno_copia_${stamp}.json`, JSON.stringify({ app: 'entreno', v: 1, sets }, null, 1), 'application/json');
  if (kind === 'cargas') {
    const rows = bestPerDay(sets).map((b) => [fmtDate(b.date), b.session, b.ex, b.kg, b.reps, b.series, b.rir, b.e1rm, b.note]);
    return download(`cargas_${stamp}.csv`, toCSV(['Fecha', 'Sesión', 'Ejercicio', 'Peso (kg)', 'Reps', 'Series', 'RIR', '1RM est. (kg)', 'Notas'], rows), 'text/csv');
  }
  const rows = sessionsPerDay(sets).map((d) => [fmtDate(d.date), d.day, d.session, d.min, null]);
  download(`sesiones_${stamp}.csv`, toCSV(['Fecha', 'Día', 'Sesión', 'Minutos cardio', 'Nota'], rows), 'text/csv');
}

async function importar(file) {
  try {
    const data = JSON.parse(await file.text());
    if (!Array.isArray(data?.sets)) throw new Error('formato');
    const before = sets.length;
    if (!commit(mergeSets(sets, data.sets))) return;
    alert(`Copia restaurada: ${sets.length - before} registros nuevos.`);
    render();
  } catch {
    alert('Ese archivo no es una copia de seguridad de Entreno.');
  }
}

// ---------- render y eventos ----------
function render() {
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === st.tab));
  main.innerHTML = st.tab === 'hoy' ? viewHoy() : st.tab === 'hist' ? viewHist() : viewDatos();
}

$('#tabs').onclick = (e) => { const t = e.target.closest('[data-tab]'); if (t) { st.tab = t.dataset.tab; render(); } };
$('#fecha').value = st.date;
$('#fecha').onchange = (e) => { if (!e.target.value) return; st.date = e.target.value; st.sel = forDay(st.date); st.open = null; render(); };
main.onclick = (e) => {
  const t = e.target.closest('[data-sel],[data-toggle],[data-add],[data-del],[data-hist],[data-exp]');
  if (!t) return;
  const d = t.dataset;
  if (d.sel != null) { st.sel = Number(d.sel); st.open = null; }
  else if (d.toggle != null) st.open = st.open === Number(d.toggle) ? null : Number(d.toggle);
  else if (d.add != null) return addSet(Number(d.add));
  else if (d.del != null) { if (!confirm('¿Borrar esta serie?') || !commit(sets.filter((s) => s.id !== d.del))) return; }
  else if (d.hist != null) st.histOpen = st.histOpen === d.hist ? null : d.hist;
  else if (d.exp != null) return exportar(d.exp);
  render();
};
main.onchange = (e) => { if (e.target.id === 'imp' && e.target.files[0]) importar(e.target.files[0]); };

render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
