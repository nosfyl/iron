// what can be done from Vantage's search: "log curl 3x10 25", "weight 180"
import '/apps/iron/data';
const { IRON_MOVES: MOVES, IRON_DAYS: DAYS } = window, IDS = Object.keys(MOVES);
const SAY = { bench: 'floor-press', 'bench press': 'floor-press', squat: 'goblet-squat', deadlift: 'romanian-deadlift', rdl: 'romanian-deadlift', ohp: 'shoulder-press', press: 'floor-press', row: 'one-arm-row', lunge: 'reverse-lunge', situp: 'weighted-crunch', pushup: 'push-up' };
async function api(path, body, method = body ? 'POST' : 'GET') {
  const r = await fetch('/apps/iron/api/' + path, { method, credentials: 'include', headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  if (!r.ok) throw Error(r.status === 403 ? 'log in first' : 'not saved');
  return r.status === 204 ? null : r.json();
}
const changed = (x) => { const c = new BroadcastChannel('iron'); c.postMessage('changed'); c.close(); return x; }; // an open page reads it again
const words = (s) => s.toLowerCase().replace(/[^a-z]+/g, ' ').trim();

// the moves a name could mean, the likeliest first
function find(name) {
  const w = words(name); if (!w) return [];
  const sure = SAY[w] || IDS.find((k) => words(k) === w || words(MOVES[k].name) === w), all = w.split(' ');
  const hits = IDS.filter((k) => { const has = [...words(MOVES[k].name).split(' '), ...words(k).split(' ')]; return all.every((x) => has.some((y) => y.startsWith(x) || y + 's' === x)); });
  return [...new Set([sure, ...hits].filter(Boolean))].slice(0, 4);
}
const dayOf = (ex) => (DAYS.find((d) => d.moves.includes(ex)) || DAYS.find((d) => d.moves.some((m) => (MOVES[m].alts || []).includes(ex))) || DAYS[0]);
const same = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();

// today's workout for that day if there is one, or a new one
async function log(ex, sets) {
  const day = dayOf(ex), s = await api('state'), w = s.workouts.find((x) => x.day === day.id && same(x.at, Date.now())), said = `${MOVES[ex].name} logged in today’s ${day.name}`;
  if (!w) { const n = await api('workout', { day: day.id, note: '', entries: [{ ex, sets }] }); return changed({ said, undo: () => api('workout/' + n.id, null, 'DELETE').then(changed) }); }
  const has = w.entries.some((e) => e.ex === ex), body = (entries) => ({ day: w.day, note: w.note, at: w.at, entries });
  await api('workout/' + w.id, body(has ? w.entries.map((e) => (e.ex === ex ? { ex, sets: [...e.sets, ...sets] } : e)) : [...w.entries, { ex, sets }]));
  return changed({ said, undo: () => api('workout/' + w.id, body(w.entries)).then(changed) });
}

export default (q) => {
  const low = q.toLowerCase().trim(), hint = (w, title, sub) => (w.startsWith(low) ? [{ title, sub, fill: w + ' ' }] : []);
  let m = low.match(/^weight\s+(\d+(?:\.\d)?)\s*(?:lbs?)?$/);
  if (m) { const lbs = Math.round(m[1] * 10); return lbs > 0 && lbs <= 10000 ? [{ title: `Body weight: ${lbs / 10} lb`, sub: 'Today', run: async () => { const w = await api('weight', { lbs }); return changed({ said: `Body weight: ${lbs / 10} lb`, undo: () => api('weight/' + w.id, null, 'DELETE').then(changed) }); } }] : []; }
  if (!(m = low.match(/^log\s+(.+)$/))) return [...hint('log', 'log curl 3x10 25', 'Sets × reps, then pounds'), ...hint('weight', 'weight 180', 'Log your body weight')];
  let rest = m[1], n = null, lbs = null;
  rest = rest.replace(/(\d+)\s*[x×]\s*(\d+)/, (_, a, b) => { n = [+a, +b]; return ' '; }).replace(/(?:@|\bat\b)?\s*(\d+(?:\.\d)?)\s*(?:lbs?\b)?/, (_, a) => { lbs = +a; return ' '; });
  if (/\d/.test(rest) || n && !(n[0] > 0 && n[0] <= 20 && n[1] > 0 && n[1] <= 1000) || lbs > 200) return [];
  return find(rest).map((ex) => {
    const v = MOVES[ex], w = v.bw ? lbs || 0 : lbs, name = words(ex); // still to say: how many, or how heavy
    if (!n || w == null) return { title: `log ${name} ${n ? n.join('x') : v.sets + 'x' + v.reps[0]}${v.bw ? '' : ' ' + (lbs ?? v.start)}`, sub: v.name, fill: `log ${name} ${n ? n.join('x') + ' ' : ''}` };
    return { title: `${v.name}: ${n[0]} × ${n[1]}${v.unit === 'sec' ? ' sec' : ''}${w ? ` at ${w} lb` : ''}`, sub: dayOf(ex).name, run: () => log(ex, Array.from({ length: n[0] }, () => ({ lbs: Math.round(w * 10), reps: n[1] }))) };
  });
};
