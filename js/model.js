/* Tietomalli ja laskenta. Ei riipu selaimesta, joten testattavissa Nodella. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.Model = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MODES = {
    sets: 'Sarjat',
    endurance: 'Kestävyys',
    intervals: 'Vedot',
    free: 'Vapaa',
    rest: 'Ei harjoitusta',
  };
  const MODE_HELP = {
    sets: 'Liikkeet, sarjat, toistot ja painot',
    endurance: 'Kesto, matka, syke ja vauhti',
    intervals: 'Vetojen määrä, matka, ajat ja palautus',
    free: 'Kesto ja sisältö tekstinä',
    rest: 'Päivä ilman harjoittelua, ei lasketa harjoituksiin',
  };
  const PACES = { km: 'min/km', kmh: 'km/h', m100: 'min/100 m' };
  const FEELINGS = ['', 'Erittäin huono', 'Huono', 'Kohtalainen', 'Hyvä', 'Erinomainen'];
  const MONTHS = ['tammikuu', 'helmikuu', 'maaliskuu', 'huhtikuu', 'toukokuu', 'kesäkuu', 'heinäkuu',
    'elokuu', 'syyskuu', 'lokakuu', 'marraskuu', 'joulukuu'];
  const DAYS = ['ma', 'ti', 'ke', 'to', 'pe', 'la', 'su'];
  const DAYS_LONG = ['maanantai', 'tiistai', 'keskiviikko', 'torstai', 'perjantai', 'lauantai', 'sunnuntai'];

  const s = (id, name, short, mode, color, pace) => ({ id, name, short, mode, color, pace: pace || 'km', hidden: false });
  const DEFAULT_SPORTS = [
    s('lihaskunto', 'Lihaskunto', 'LK', 'sets', 2),
    s('kuntosali', 'Kuntosali', 'KS', 'sets', 8),
    s('kavely', 'Kävely', 'KÄ', 'endurance', 6),
    s('juoksu', 'Juoksu', 'JU', 'endurance', 1),
    s('juoksuvedot', 'Juoksuvedot', 'JV', 'intervals', 7),
    s('nopeus', 'Nopeusharjoitus', 'NO', 'intervals', 5),
    s('uinti', 'Uinti', 'UI', 'endurance', 3, 'm100'),
    s('vesijuoksu', 'Vesijuoksu', 'VJ', 'endurance', 3),
    s('pallo', 'Palloharjoitus - joukkue', 'PJ', 'free', 4),
    s('pallo-oma', 'Palloharjoitus - omatoiminen', 'PO', 'free', 4),
    s('pallo-akatemia', 'Palloharjoitus - akatemia', 'PA', 'free', 4),
    s('peli', 'Peli', 'JP', 'free', 5),
    s('peli-verryttely', 'Pelin alkuverryttely', 'PV', 'free', 5),
    s('pyoraily', 'Pyöräily', 'PY', 'endurance', 7, 'kmh'),
    s('kuntopyora', 'Kuntopyörä', 'KP', 'endurance', 7, 'kmh'),
    s('hiihto', 'Hiihto', 'HT', 'endurance', 1, 'kmh'),
    s('fysiikka', 'Fysiikkaharjoitus', 'FY', 'sets', 8),
    s('fysio', 'Fysioterapeutin harjoitteet', 'FT', 'sets', 2),
    s('aamu', 'Urheilijan aamu', 'UA', 'free', 4),
    s('lepo', 'Ei harjoittelua', 'EH', 'rest', 6),
  ].map((x, i) => ({ ...x, order: i }));

  /* Lajiluettelon versio. Kasvata, kun oletuslajeja lisätään, ja lisää uudet id:t alle. */
  const SPORTS_VERSION = 4;
  const ADDED = { 2: ['pallo-oma', 'pallo-akatemia', 'pyoraily', 'kuntopyora', 'hiihto'], 3: ['peli', 'peli-verryttely'], 4: ['fysiikka', 'fysio', 'aamu', 'lepo'] };
  /* Vanha oletusnimi vaihdetaan; käyttäjän itse muokkaamaan nimeen ei kosketa. */
  const renameOld = (x) => (x.id === 'pallo' && x.name === 'Palloharjoitus' && x.short === 'PA' ? { ...x, name: 'Palloharjoitus - joukkue', short: 'PJ' } : x);
  /* Tuo asennetun sovelluksen lajit nykyiseen versioon. Samannimistä omaa lajia ei lisätä toiseen kertaan. */
  function migrateSports(list, from) {
    const out = [...list].sort((a, b) => a.order - b.order).map(renameOld);
    for (let v = from + 1; v <= SPORTS_VERSION; v++) {
      const add = DEFAULT_SPORTS.filter((d) => (ADDED[v] || []).includes(d.id) &&
        !out.some((x) => x.id === d.id || x.name.toLowerCase() === d.name.toLowerCase()));
      for (const d of add) { /* oletusjärjestyksessä edellisen lajin perään */
        const prev = DEFAULT_SPORTS.slice(0, d.order).reverse().find((p) => out.some((x) => x.id === p.id));
        out.splice(prev ? out.findIndex((x) => x.id === prev.id) + 1 : out.length, 0, { ...d });
      }
    }
    return out.map((x, i) => ({ ...x, order: i }));
  }

  const e = (id, name, timed) => ({ id, name, timed: !!timed, hidden: false });
  const DEFAULT_EXERCISES = [
    e('kyykky', 'Kyykky'), e('penkki', 'Penkkipunnerrus'), e('maastaveto', 'Maastaveto'),
    e('kulmasoutu', 'Kulmasoutu'), e('ylatalja', 'Ylätalja'), e('pystypunnerrus', 'Pystypunnerrus'),
    e('jalkaprassi', 'Jalkaprässi'), e('hauis', 'Hauiskääntö'), e('ojentaja', 'Ojentajapunnerrus'),
    e('leuanveto', 'Leuanveto'), e('punnerrus', 'Punnerrus'), e('askelkyykky', 'Askelkyykky'),
    e('vatsa', 'Vatsarutistus'), e('selka', 'Selän ojennus'), e('lankku', 'Lankku', true),
  ];

  /* Harjoituspaikat; aakkostetaan näytettäessä. */
  const DEFAULT_PLACES = ['Lehtomäen pallokenttä', 'Sarkolan pallokenttä', 'Kuntosali Aktiivi', 'Kuusaan Kunto-Mekka', 'Sami Hyypiä Areena',
    'Saviniemen pallokenttä', 'Kuusankosken urheilupuisto', 'Kouvolan uimahalli', 'Kuusankosken uimahalli', 'Saviniemen palloiluhalli',
    'Valkealan tekonurmi', 'Valkealan nurmikenttä', 'Valkealan urheilukenttä', 'Korian pallokenttä', 'Jäähallin kuntosali',
    'Jäähallin juoksusuora', 'Kalliosuojan juoksusuora', 'Kalliosuojan kuntosali']
    .map((name) => ({ id: 'p-' + name.toLowerCase().replace(/[äå]/g, 'a').replace(/ö/g, 'o').replace(/[^a-z0-9]+/g, '-'), name, hidden: false }));
  const byName = (a, b) => a.name.localeCompare(b.name, 'fi');

  /* ---------- Päivämäärät: aina paikallinen 'VVVV-KK-PP' ---------- */
  const p2 = (n) => String(n).padStart(2, '0');
  const toISO = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  const fromISO = (t) => { const [y, m, d] = t.split('-').map(Number); return new Date(y, m - 1, d, 12); };
  const addDays = (iso, n) => { const d = fromISO(iso); d.setDate(d.getDate() + n); return toISO(d); };
  const addMonths = (iso, n) => { const d = fromISO(iso); return toISO(new Date(d.getFullYear(), d.getMonth() + n, 1, 12)); };
  const weekday = (iso) => (fromISO(iso).getDay() + 6) % 7;
  const weekStart = (iso) => addDays(iso, -weekday(iso));
  const monthStart = (iso) => iso.slice(0, 8) + '01';
  const monthEnd = (iso) => addDays(addMonths(iso, 1), -1);
  function isoWeek(iso) {
    const th = fromISO(addDays(weekStart(iso), 3));
    const first = weekStart(`${th.getFullYear()}-01-04`);
    return { year: th.getFullYear(), week: 1 + Math.round((fromISO(weekStart(iso)) - fromISO(first)) / 6048e5) };
  }
  const isDate = (t) => typeof t === 'string' && /^\d{4}-\d\d-\d\d$/.test(t) && toISO(fromISO(t)) === t;

  /* ---------- Muotoilu ---------- */
  const fmtDate = (iso) => { const d = fromISO(iso); return `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`; };
  const fmtDay = (iso) => `${DAYS[weekday(iso)]} ${fmtDate(iso)}`;
  function fmtNum(n, dec) {
    if (n == null) return '';
    const f = 10 ** (dec == null ? 2 : dec);
    const [i, d] = String(Math.round(n * f) / f).split('.');
    return i.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') + (d ? ',' + d : '');
  }
  function fmtDur(sec) {
    if (sec == null) return '';
    sec = Math.round(sec);
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), r = sec % 60;
    const out = [];
    if (h) out.push(h + ' h');
    if (m) out.push(m + ' min');
    if (r || !out.length) out.push(r + ' s');
    return out.join(' ');
  }
  /* Summat: yli tunnin kestot minuutin tarkkuudella. */
  const fmtTotal = (sec) => fmtDur(sec >= 3600 ? Math.round(sec / 60) * 60 : sec);
  /* Vetoajat: sadasosat säilyvät. 75.4 -> "1:15,4" */
  function fmtTime(sec) {
    if (sec == null) return '';
    const c = Math.round(sec * 100);
    const m = Math.floor(c / 6000);
    const r = fmtNum((c % 6000) / 100);
    if (!m) return r + ' s';
    return `${m}:${(c % 6000) < 1000 ? '0' : ''}${r}`;
  }
  const fmtClock = (sec) => { sec = Math.round(sec); return `${Math.floor(sec / 60)}:${p2(sec % 60)}`; };
  const fmtDist = (m) => (m == null ? '' : m < 1000 ? fmtNum(m) + ' m' : fmtNum(m / 1000) + ' km');

  function parseNum(t) {
    t = String(t == null ? '' : t).replace(/[\s\u00a0]/g, '').replace(',', '.');
    if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
    const n = Number(t);
    return Number.isFinite(n) ? n : null;
  }

  /* ---------- Johdetut arvot ---------- */
  function paceValue(w, sport) {
    if (!w.dur || !w.dist) return null;
    if (sport.pace === 'kmh') return (w.dist / 1000) / (w.dur / 3600);
    return w.dur / (w.dist / (sport.pace === 'm100' ? 100 : 1000));
  }
  function fmtPaceValue(v, sport) {
    if (v == null) return '';
    return sport.pace === 'kmh' ? fmtNum(v, 1) + ' km/h' : `${fmtClock(v)} ${PACES[sport.pace]}`;
  }
  const fmtPace = (w, sport) => fmtPaceValue(paceValue(w, sport), sport);

  /* Kokonaismatka; vedoissa lasketaan vedoista, jos kokonaismatkaa ei ole annettu. */
  function distanceOf(w, sport) {
    if (sport.mode !== 'endurance' && sport.mode !== 'intervals') return null;
    if (w.dist != null) return w.dist;
    const v = w.intervals;
    if (sport.mode === 'intervals' && v && v.count && v.dist) return v.count * v.dist;
    return null;
  }
  function intervalStats(v) {
    const t = ((v && v.results) || []).slice(0, (v && v.count) || 0).filter((x) => x != null);
    if (!t.length) return null;
    return { n: t.length, avg: t.reduce((a, b) => a + b, 0) / t.length, best: Math.min(...t) };
  }
  const setFilled = (x) => x.reps != null || x.weight != null || x.secs != null;
  function fmtSet(x, timed) {
    if (timed) return (x.secs != null ? fmtDur(x.secs) : '–') + (x.weight ? ` / ${fmtNum(x.weight)} kg` : '');
    if (x.weight == null || x.weight === 0) return (x.reps != null ? x.reps : '–') + ' toistoa';
    return `${x.reps != null ? x.reps : '–'} × ${fmtNum(x.weight)} kg`;
  }
  /* Peräkkäiset samat sarjat tiivistetään: "3 × (10 × 60 kg)" */
  function fmtSets(ex) {
    const out = [];
    for (const t of ex.sets.filter(setFilled).map((x) => fmtSet(x, ex.timed))) {
      const last = out[out.length - 1];
      if (last && last.t === t) last.n++; else out.push({ t, n: 1 });
    }
    return out.map((o) => (o.n > 1 ? `${o.n} × (${o.t})` : o.t)).join(', ');
  }
  const volume = (ex) => (ex.timed ? 0 : ex.sets.reduce((a, x) => a + (x.reps || 0) * (x.weight || 0), 0));

  function brief(w, sport, exName) {
    const out = [];
    if (sport.mode === 'sets') {
      const l = w.exercises.filter((x) => x.sets.some(setFilled)).map((x) => exName(x.exId));
      if (l.length) out.push(l.join(', '));
    } else if (sport.mode === 'endurance') {
      if (w.dist != null) out.push(fmtDist(w.dist));
      const p = fmtPace(w, sport); if (p) out.push(p);
      if (w.hr) out.push(w.hr + ' bpm');
    } else if (sport.mode === 'intervals') {
      const v = w.intervals;
      if (v.count) out.push(`${v.count} ${v.dist ? '× ' + fmtDist(v.dist) : v.secs ? '× ' + fmtTime(v.secs) : 'vetoa'}`);
      const st = intervalStats(v); if (st) out.push('ka. ' + fmtTime(st.avg));
    } else if (sport.mode === 'free' && w.content) out.push(w.content.replace(/\s+/g, ' '));
    return out.join(' · ');
  }

  /* ---------- Merkinnät ---------- */
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
  const newWorkout = (sportId, date, time) => normalize({ id: uid(), sportId, date, time, draft: true, academy: academyDefault(sportId) });
  const academyDefault = (sportId) => sportId === 'pallo-akatemia';

  const num = (v, max, int) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? (int ? Math.round(v) : v) : null);
  const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
  const idStr = (v) => (typeof v === 'string' && /^[\w-]{1,64}$/.test(v) ? v : null);

  /* Pakottaa merkinnän tunnettuun muotoon; myös varmuuskopion luku kulkee tästä. */
  function normalize(w) {
    if (!w || !idStr(w.id) || !idStr(w.sportId) || !isDate(w.date)) return null;
    const v = w.intervals || {};
    return {
      id: w.id, sportId: w.sportId, date: w.date,
      time: /^([01]\d|2[0-3]):[0-5]\d$/.test(w.time) ? w.time : '',
      draft: !!w.draft, placeId: idStr(w.placeId), academy: !!w.academy,
      dur: num(w.dur, 360000), dist: num(w.dist, 1e7), hr: num(w.hr, 300, true),
      rpe: num(w.rpe, 10, true) || null, feeling: num(w.feeling, 5, true) || null,
      content: str(w.content, 10000), notes: str(w.notes, 10000),
      exercises: (Array.isArray(w.exercises) ? w.exercises : []).filter((x) => x && idStr(x.exId)).map((x) => ({
        exId: x.exId, timed: !!x.timed,
        sets: (Array.isArray(x.sets) ? x.sets : []).filter(Boolean).slice(0, 200).map((q) => ({
          reps: num(q.reps, 100000, true), weight: num(q.weight, 10000), secs: num(q.secs, 360000),
        })),
      })),
      intervals: {
        count: num(v.count, 200, true), dist: num(v.dist, 1e6), secs: num(v.secs, 360000), rest: num(v.rest, 360000),
        results: (Array.isArray(v.results) ? v.results : []).slice(0, 200).map((t) => num(t, 360000)),
      },
      created: num(w.created, 1e14) || Date.now(), updated: num(w.updated, 1e14) || Date.now(),
    };
  }
  function normalizeSport(x) {
    if (!x || !idStr(x.id) || !str(x.name, 40).trim() || !Object.hasOwn(MODES, x.mode)) return null;
    return {
      id: x.id, name: str(x.name, 40).trim(), short: (str(x.short, 2) || str(x.name, 2)).toUpperCase(), mode: x.mode,
      color: Math.min(8, Math.max(1, num(x.color, 8, true) || 1)), pace: Object.hasOwn(PACES, x.pace) ? x.pace : 'km',
      hidden: !!x.hidden, order: num(x.order, 1e6) || 0,
    };
  }
  function normalizeExercise(x) {
    if (!x || !idStr(x.id) || !str(x.name, 60).trim()) return null;
    return { id: x.id, name: str(x.name, 60).trim(), timed: !!x.timed, hidden: !!x.hidden };
  }

  function normalizePlace(x) {
    if (!x || !idStr(x.id) || !str(x.name, 60).trim()) return null;
    return { id: x.id, name: str(x.name, 60).trim(), hidden: !!x.hidden };
  }

  function readBackup(text) {
    let o;
    try { o = JSON.parse(text); } catch (_) { throw new Error('Tiedosto ei ole varmuuskopio.'); }
    if (!o || o.app !== 'harjoituspaivakirja' || !Array.isArray(o.workouts)) throw new Error('Tiedosto ei ole harjoituspäiväkirjan varmuuskopio.');
    if (o.version > 1) throw new Error('Varmuuskopio on tehty uudemmalla sovellusversiolla. Päivitä sovellus ensin.');
    const all = (l, f) => (Array.isArray(l) ? l : []).map(f).filter(Boolean);
    const r = { workouts: all(o.workouts, normalize), sports: all(o.sports, normalizeSport).map(renameOld), exercises: all(o.exercises, normalizeExercise), places: all(o.places, normalizePlace) };
    r.nick = str(o.nick, 30).trim();
    r.skipped = o.workouts.length - r.workouts.length;
    return r;
  }

  /* Akatemiaraportin pohja: organisaation tiedot tuodaan tiedostona, eivätkä ne ole sovelluksen koodissa. */
  function readTemplate(text) {
    let o;
    try { o = JSON.parse(text); } catch (_) { throw new Error('Tiedosto ei ole raporttipohja.'); }
    if (!o || o.app !== 'harjoituspaivakirja' || o.type !== 'raporttipohja') throw new Error('Tiedosto ei ole raporttipohja.');
    if (o.version > 1) throw new Error('Raporttipohja on tehty uudemmalla sovellusversiolla. Päivitä sovellus ensin.');
    const lines = (l, n) => (Array.isArray(l) ? l : []).map((x) => str(x, 300).trim()).filter(Boolean).slice(0, n);
    const g = o.logo || {}, sig = o.signatures || {}, cols = lines(o.columns, 3);
    const t = {
      org: str(o.org, 100).trim(), contact: lines(o.contact, 5), title: str(o.title, 120).trim(),
      columns: cols.length === 3 ? cols : ['PVM', 'HARJOITUSPAIKKA', 'HARJOITUKSEN SISÄLTÖ'],
      instructionsTitle: str(o.instructionsTitle, 120).trim(), instructions: lines(o.instructions, 8),
      signatures: { athlete: str(sig.athlete, 100), coach: str(sig.coach, 100), name: str(sig.name, 100) },
      logo: typeof g.data === 'string' && g.data.length < 2e6 && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+=*$/.test(g.data) && g.width > 0 && g.height > 0
        ? { data: g.data, width: Number(g.width), height: Number(g.height) } : null,
    };
    if (!t.title) throw new Error('Raporttipohjasta puuttuu otsikko.');
    return t;
  }

  const byTime = (a, b) => (a.date + (a.time || '99')).localeCompare(b.date + (b.time || '99')) || a.created - b.created;
  const between = (list, a, b) => list.filter((w) => !w.draft && w.date >= a && w.date <= b).sort(byTime);

  function summarize(list, sportOf) {
    const make = () => ({ n: 0, dur: 0, dist: 0, rpeSum: 0, rpeN: 0, rest: 0, academy: 0, missed: 0 });
    const total = make(), map = new Map();
    for (const w of list) {
      const sp = sportOf(w.sportId);
      if (!map.has(sp.id)) map.set(sp.id, { sport: sp, ...make() });
      if (sp.mode === 'rest') { total.rest++; if (w.academy) total.missed++; map.get(sp.id).n++; continue; } /* ei ole harjoitus */
      for (const t of [total, map.get(sp.id)]) {
        t.n++; if (w.academy) t.academy++; t.dur += w.dur || 0; t.dist += distanceOf(w, sp) || 0;
        if (w.rpe) { t.rpeSum += w.rpe; t.rpeN++; }
      }
    }
    const fin = (t) => { t.rpe = t.rpeN ? t.rpeSum / t.rpeN : null; return t; };
    return { total: fin(total), sports: [...map.values()].map(fin).sort((a, b) => a.sport.order - b.sport.order) };
  }

  /* Liikkeen edellinen kerta ennen annettua merkintää. */
  function previousExercise(list, w, exId) {
    let best = null;
    for (const o of list) {
      if (o.draft || o.id === w.id || byTime(o, w) >= 0) continue;
      const x = o.exercises.find((q) => q.exId === exId && q.sets.some(setFilled));
      if (x && (!best || byTime(o, best.w) > 0)) best = { w: o, ex: x };
    }
    return best;
  }

  return { MODES, MODE_HELP, PACES, FEELINGS, MONTHS, DAYS, DAYS_LONG, DEFAULT_SPORTS, DEFAULT_EXERCISES, SPORTS_VERSION, migrateSports, DEFAULT_PLACES, byName, normalizePlace, academyDefault,
    toISO, fromISO, addDays, addMonths, weekday, weekStart, monthStart, monthEnd, isoWeek, isDate,
    fmtDate, fmtDay, fmtNum, fmtDur, fmtTotal, fmtTime, fmtClock, fmtDist, parseNum, paceValue, fmtPaceValue, fmtPace,
    distanceOf, intervalStats, setFilled, fmtSet, fmtSets, volume, brief, uid, newWorkout, normalize,
    normalizeSport, normalizeExercise, readBackup, readTemplate, byTime, between, summarize, previousExercise };
});
