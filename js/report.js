/* Raportin sisältö yhdestä lähteestä: sama rakenne näytölle, PDF:ään ja Exceliin. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(require('./model.js'));
  else root.Report = make(root.Model);
})(typeof self !== 'undefined' ? self : this, function (M) {
  'use strict';
  const cap = (t) => t[0].toUpperCase() + t.slice(1);

  function range(kind, date) {
    if (kind === 'day') return [date, date];
    if (kind === 'week') return [M.weekStart(date), M.addDays(M.weekStart(date), 6)];
    return [M.monthStart(date), M.monthEnd(date)];
  }
  function label(kind, date) {
    if (kind === 'day') return `${cap(M.DAYS_LONG[M.weekday(date)])} ${M.fmtDate(date)}`;
    if (kind === 'week') {
      const [a, b] = range(kind, date), k = M.isoWeek(date);
      return `Viikko ${k.week}/${k.year} (${M.fmtDate(a)}–${M.fmtDate(b)})`;
    }
    return `${cap(M.MONTHS[Number(date.slice(5, 7)) - 1])} ${date.slice(0, 4)}`;
  }

  function details(w, ctx, title) {
    const sp = ctx.sportOf(w.sportId), rows = [], out = [];
    const add = (k, v) => { if (v) rows.push([k, v]); };
    if (sp.mode === 'rest') add('Akatemiaharjoitus', w.academy ? 'Jäi väliin' : '');
    else {
      add('Harjoituspaikka', ctx.placeName(w.placeId));
      add('Akatemiaharjoitus', w.academy ? 'Kyllä' : '');
      add('Kesto', M.fmtDur(w.dur));
    }
    if (sp.mode === 'endurance' || sp.mode === 'intervals') {
      add('Matka', M.fmtDist(M.distanceOf(w, sp)));
      if (sp.mode === 'endurance') add(sp.pace === 'kmh' ? 'Keskinopeus' : 'Keskivauhti', M.fmtPace(w, sp));
    }
    if (sp.mode === 'intervals') {
      const v = w.intervals, st = M.intervalStats(v);
      add('Vetoja', v.count ? String(v.count) : '');
      add('Vedon matka', M.fmtDist(v.dist));
      add('Vedon tavoiteaika', M.fmtTime(v.secs));
      add('Palautus', M.fmtDur(v.rest));
      if (st) { add('Vetojen keskiarvo', M.fmtTime(st.avg)); add('Paras veto', M.fmtTime(st.best)); }
    }
    if (sp.mode !== 'rest') {
      add('Keskisyke', w.hr ? w.hr + ' bpm' : '');
      add('Rasittavuus', w.rpe ? w.rpe + ' / 10' : '');
    }
    add('Fiilis', w.feeling ? M.FEELINGS[w.feeling] : '');
    out.push({ type: 'kv', title, rows });
    if (sp.mode === 'sets') {
      const l = w.exercises.filter((x) => x.sets.some(M.setFilled));
      if (l.length) out.push({ type: 'table', head: ['Liike', 'Sarjat', 'Kokonaispaino'], num: [2],
        rows: l.map((x) => [ctx.exName(x.exId), M.fmtSets(x), M.volume(x) ? M.fmtNum(M.volume(x)) + ' kg' : '–']) });
    }
    if (sp.mode === 'intervals') {
      const r = w.intervals.results.slice(0, w.intervals.count || 0);
      if (r.some((t) => t != null)) out.push({ type: 'table', head: ['Veto', 'Aika'], num: [1],
        rows: r.map((t, i) => [String(i + 1), t == null ? '–' : M.fmtTime(t)]) });
    }
    if (sp.mode === 'free' && w.content) out.push({ type: 'text', title: 'Sisältö', text: w.content });
    if (w.notes) out.push({ type: 'text', title: 'Muistiinpanot', text: w.notes });
    return out;
  }

  const head = (w, ctx) => ctx.sportOf(w.sportId).name + (w.time ? ` klo ${w.time.replace(':', '.')}` : '');

  function totals(sum) {
    const t = sum.total, r = [['Harjoituksia', String(t.n)]];
    if (t.academy) r.push(['Akatemiaharjoituksia', String(t.academy)]);
    if (t.missed) r.push(['Akatemiaharjoituksia väliin', String(t.missed)]);
    if (t.rest) r.push(['Merkintöjä ilman harjoittelua', String(t.rest)]);
    if (t.dur) r.push(['Kesto yhteensä', M.fmtTotal(t.dur)]);
    if (t.dist) r.push(['Matka yhteensä', M.fmtDist(t.dist)]);
    if (t.rpe) r.push(['Rasittavuus keskimäärin', M.fmtNum(t.rpe, 1) + ' / 10']);
    return r;
  }
  const bySport = (sum) => ({ type: 'table', title: 'Lajeittain', head: ['Laji', 'Kerrat', 'Kesto', 'Matka', 'Rasitus'], num: [1, 2, 3, 4],
    rows: sum.sports.map((x) => [x.sport.name, String(x.n), x.dur ? M.fmtTotal(x.dur) : '–', x.dist ? M.fmtDist(x.dist) : '–', x.rpe ? M.fmtNum(x.rpe, 1) : '–']) });

  function weeks(list, a, b, ctx) {
    const rows = [];
    for (let d = M.weekStart(a); d <= b; d = M.addDays(d, 7)) {
      const from = d < a ? a : d, end = M.addDays(d, 6), to = end > b ? b : end;
      const t = M.summarize(M.between(list, from, to), ctx.sportOf).total;
      const f = (x) => M.fmtDate(x).replace(/\d{4}$/, '');
      rows.push([`Vk ${M.isoWeek(d).week} (${f(from)}–${f(to)})`, String(t.n), t.dur ? M.fmtTotal(t.dur) : '–',
        t.dist ? M.fmtDist(t.dist) : '–', t.rpe ? M.fmtNum(t.rpe, 1) : '–']);
    }
    return { type: 'table', title: 'Viikoittain', head: ['Viikko', 'Kerrat', 'Kesto', 'Matka', 'Rasitus'], num: [1, 2, 3, 4], rows };
  }

  /* kind: workout | day | week | month */
  function build(kind, key, all, ctx) {
    const r = content(kind, key, all, ctx);
    if (r) {
      r.nick = (ctx.nick || '').trim();
      const n = slug(r.nick, ''); if (n) r.file += '-' + n;
    }
    return r;
  }
  function content(kind, key, all, ctx) {
    if (kind === 'workout') {
      const w = all.find((x) => x.id === key);
      if (!w) return null;
      return { kind, title: head(w, ctx), subtitle: label('day', w.date), file: `harjoitus-${w.date}-${slug(ctx.sportOf(w.sportId).name)}`,
        workouts: [w], sections: details(w, ctx) };
    }
    const [a, b] = range(kind, key), list = M.between(all, a, b), sum = M.summarize(list, ctx.sportOf);
    const k = M.isoWeek(key);
    const r = { kind, workouts: list, title: { day: 'Päiväraportti', week: 'Viikkoraportti', month: 'Kuukausiraportti' }[kind], subtitle: label(kind, key),
      file: { day: `paiva-${key}`, week: `viikko-${k.year}-${String(k.week).padStart(2, '0')}`, month: `kuukausi-${key.slice(0, 7)}` }[kind], sections: [] };
    if (!list.length) return r;
    r.sections.push({ type: 'kv', title: 'Yhteenveto', rows: totals(sum) });
    if (kind === 'day') {
      for (const w of list) r.sections.push(...details(w, ctx, head(w, ctx)));
      return r;
    }
    r.sections.push(bySport(sum));
    if (kind === 'month') r.sections.push(weeks(all, a, b, ctx));
    r.sections.push({ type: 'table', title: 'Harjoitukset', wide: true, head: ['Päivä', 'Laji', 'Kesto', 'Rasitus', 'Tiedot'], num: [2, 3],
      rows: list.map((w) => [M.fmtDay(w.date), ctx.sportOf(w.sportId).name, w.dur ? M.fmtDur(w.dur) : '–', w.rpe ? String(w.rpe) : '–',
        [M.brief(w, ctx.sportOf(w.sportId), ctx.exName), ...extra(w, ctx), w.notes.replace(/\s+/g, ' ')].filter(Boolean).join(' – ') || '–']) });
    return r;
  }
  /* Paikka ja akatemia. Merkinnässä 'Ei harjoittelua' akatemiaruutu tarkoittaa, että harjoitus jäi väliin. */
  const extra = (w, ctx) => (ctx.sportOf(w.sportId).mode === 'rest' ? ['', w.academy ? 'Akatemiaharjoitus jäi väliin' : ''] : [ctx.placeName(w.placeId), w.academy ? 'Akatemiaharjoitus' : '']);
  const slug = (t, none = 'laji') => t.toLowerCase().replace(/[äå]/g, 'a').replace(/ö/g, 'o').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || none;

  /* Käyttäjän antama tiedostonimi ilman päätettä ja kiellettyjä merkkejä; tyhjä palauttaa oletuksen. */
  const fileName = (t, def) => String(t || '').replace(/\.(pdf|xlsx)\s*$/i, '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '').slice(0, 80).trim() || def;

  /* Akatemiaraportti: vain akatemiaharjoitukset ja väliin jääneet syineen. Ei sykettä, rasittavuutta eikä fiilistä. */
  function academy(all, from, to, ctx) {
    const rows = M.between(all, from, to).filter((w) => w.academy).map((w) => {
      const sp = ctx.sportOf(w.sportId), rest = sp.mode === 'rest', d = w.date.split('-'), flat = (t) => t.replace(/\s+/g, ' ').trim();
      const extraText = rest ? flat(w.notes) : sp.mode === 'free' ? flat(w.content) : '';
      return { id: w.id, date: `${M.DAYS[M.weekday(w.date)].toUpperCase()} ${d[2]}.${d[1]}.${d[0]}`, place: rest ? '' : ctx.placeName(w.placeId),
        text: (rest ? 'Ei osallistunut' : sp.name) + (extraText ? ': ' + extraText : ''),
        missing: rest ? (extraText ? '' : 'Syy puuttuu') : w.placeId ? '' : 'Harjoituspaikka puuttuu' };
    });
    const n = slug((ctx.nick || '').trim(), '');
    return { rows, file: `akatemia-${from}-${to}${n ? '-' + n : ''}` };
  }

  /* Excelin taulukot: luvut lukuina, jotta niillä voi laskea. */
  function sheets(rep, ctx) {
    const H = (l) => l.map((value) => ({ value, fontWeight: 'bold', backgroundColor: '#E6EEF8' }));
    const date = (iso) => { const [y, m, d] = iso.split('-').map(Number); return { value: new Date(Date.UTC(y, m - 1, d)), type: Date, format: 'd.m.yyyy' }; };
    const n = (v, format) => (v == null ? null : { value: v, type: Number, ...(format ? { format } : {}) });
    const t = (v) => (v ? { value: String(v), type: String, wrap: true, alignVertical: 'top' } : null);
    const round = (v, k) => (v == null ? null : Math.round(v * k) / k);
    const mk = (sheet, header, widths, rows) => ({ sheet, data: [H(header), ...rows], columns: widths.map((width) => ({ width })), stickyRowsCount: 1 });

    const sum = M.summarize(rep.workouts, ctx.sportOf);
    const line = (name, x) => [t(name), n(x.n), n(round(x.dur / 60, 10)), n(round(x.dist / 1000, 1000)), n(round(x.rpe, 10))];
    const out = [{ sheet: 'Yhteenveto', columns: [26, 12, 14, 14, 14].map((width) => ({ width })), data: [
      [{ value: rep.title, fontWeight: 'bold', fontSize: 14 }], [rep.subtitle], rep.nick ? [`Nimimerkki: ${rep.nick}`] : [], [],
      H(['Laji', 'Kerrat', 'Kesto (min)', 'Matka (km)', 'Rasittavuus']),
      ...sum.sports.map((x) => line(x.sport.name, x)),
      line('Harjoitukset yhteensä', sum.total).map((c) => (c ? { ...c, fontWeight: 'bold' } : c)),
    ] }];
    out.push(mk('Harjoitukset', ['Päivä', 'Klo', 'Viikko', 'Laji', 'Harjoituspaikka', 'Akatemia', 'Kesto (min)', 'Matka (km)', 'Vauhti', 'Keskisyke', 'Rasittavuus (1–10)', 'Fiilis (1–5)', 'Tiedot', 'Muistiinpanot'],
      [12, 8, 8, 28, 28, 11, 12, 12, 16, 11, 18, 12, 40, 40], rep.workouts.map((w) => {
        const sp = ctx.sportOf(w.sportId);
        return [date(w.date), t(w.time.replace(':', '.')), n(M.isoWeek(w.date).week), t(sp.name), ...[0, 1].map((i) => t((extra(w, ctx)[i] || '').replace('Akatemiaharjoitus jäi väliin', 'Jäi väliin').replace('Akatemiaharjoitus', 'Kyllä'))), n(round(w.dur == null ? null : w.dur / 60, 100)),
          n(M.distanceOf(w, sp) == null ? null : round(M.distanceOf(w, sp) / 1000, 1000)), t(sp.mode === 'endurance' ? M.fmtPace(w, sp) : ''), n(w.hr), n(w.rpe), n(w.feeling),
          t(sp.mode === 'free' ? w.content : M.brief(w, sp, ctx.exName)), t(w.notes)];
      })));
    const sets = [], reps = [];
    for (const w of rep.workouts) {
      const sp = ctx.sportOf(w.sportId);
      if (sp.mode === 'sets') for (const x of w.exercises) x.sets.filter(M.setFilled).forEach((q, i) =>
        sets.push([date(w.date), t(sp.name), t(ctx.exName(x.exId)), n(i + 1), x.timed ? null : n(q.reps), n(q.weight), x.timed ? n(q.secs) : null]));
      if (sp.mode === 'intervals') w.intervals.results.slice(0, w.intervals.count || 0).forEach((r, i) => {
        if (r != null) reps.push([date(w.date), t(sp.name), n(i + 1), n(w.intervals.dist), n(r, '0.00'), n(w.intervals.rest)]);
      });
    }
    if (sets.length) out.push(mk('Sarjat', ['Päivä', 'Laji', 'Liike', 'Sarja', 'Toistot', 'Paino (kg)', 'Aika (s)'], [12, 28, 24, 8, 10, 12, 10], sets));
    if (reps.length) out.push(mk('Vedot', ['Päivä', 'Laji', 'Veto', 'Matka (m)', 'Aika (s)', 'Palautus (s)'], [12, 18, 8, 12, 12, 14], reps));
    return out;
  }

  return { build, academy, fileName, sheets, range, label };
});
