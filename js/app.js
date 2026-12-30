/* Käyttöliittymä: näkymät, lomakkeet ja tapahtumat. */
(function () {
  'use strict';
  const M = Model, $ = (q, r) => (r || document).querySelector(q);
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const view = $('#view'), dlg = $('#dlg');
  let loaded = false, workouts = [], sports = [], exercises = [], places = [], meta = {};
  const today = () => M.toISO(new Date());
  const now = () => new Date().toTimeString().slice(0, 5);

  const UNKNOWN = { id: 'tuntematon', name: 'Tuntematon laji', short: '?', mode: 'free', color: 1, pace: 'km', order: 999 };
  const sportOf = (id) => sports.find((s) => s.id === id) || UNKNOWN;
  const exOf = (id) => exercises.find((x) => x.id === id);
  const exName = (id) => (exOf(id) || { name: 'Tuntematon liike' }).name;
  const placeName = (id) => (id ? (places.find((x) => x.id === id) || { name: '' }).name : '');
  const ctx = { sportOf, exName, placeName, get nick() { return meta.nick || ''; } };
  const live = () => sports.filter((s) => !s.hidden).sort((a, b) => a.order - b.order);
  const doneList = () => workouts.filter((w) => !w.draft);

  let toastT;
  function toast(t, ms) { const e = $('#toast'); e.textContent = t; e.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('show'), ms || 2600); }
  const fail = (e) => { console.error(e); toast('Tallennus epäonnistui. Tarkista puhelimen vapaa tila ja tee varmuuskopio.', 8000); };
  const setMeta = (id, value) => { meta[id] = value; return DB.put('meta', { id, value }).catch(fail); };

  /* ---------- Automaattitallennus ---------- */
  let cur = null, saveT = null;
  function changed() {
    cur.updated = Date.now();
    clearTimeout(saveT); saveT = setTimeout(flush, 300);
  }
  function flush() {
    if (!saveT) return Promise.resolve();
    clearTimeout(saveT); saveT = null;
    if (!cur) return Promise.resolve();
    if (!workouts.includes(cur)) workouts.push(cur);
    return Promise.all([DB.put('workouts', cur), setMeta('changed', Date.now())]).catch(fail);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  addEventListener('pagehide', flush);

  /* ---------- Osat ---------- */
  const badge = (s) => `<span class="badge" style="--c:var(--c${s.color})" aria-hidden="true">${esc(s.short)}</span>`;
  function item(w, showDay) {
    const s = sportOf(w.sportId), when = [showDay ? M.fmtDay(w.date) : '', w.time ? 'klo ' + w.time.replace(':', '.') : ''].filter(Boolean).join(' ');
    const sub = [when, M.brief(w, s, exName), s.mode === 'rest' && w.academy ? 'Akatemiaharjoitus jäi väliin' : ''].filter(Boolean).join(' · ') || w.notes || (s.mode === 'rest' ? M.MODES.rest : 'Ei tietoja');
    return `<a class="item" href="#/w/${w.id}">${badge(s)}<span class="g"><b>${esc(s.name)}</b><span class="sub">${esc(sub)}</span></span><span class="end">${esc(M.fmtDur(w.dur))}</span></a>`;
  }
  const seg = (act, opts, val) => `<div class="seg">${opts.map(([v, t]) => `<button data-act="${act}" data-v="${v}" aria-pressed="${v === val}">${t}</button>`).join('')}</div>`;
  const TABS = [['', 'Päiväkirja', '<path d="M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2zM9 9h6M9 13h4"/>'],
    ['kalenteri', 'Kalenteri', '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>'],
    ['seuranta', 'Seuranta', '<path d="M4 20h16M7 16v-4M12 16V6M17 16v-7"/>'],
    ['raportit', 'Raportit', '<path d="M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5"/>'],
    ['asetukset', 'Asetukset', '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>']];
  function tabs(a) { $('#tabs').innerHTML = TABS.map(([p, t, i]) => `<a href="#/${p}" ${p === a ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${i}</svg>${t}</a>`).join(''); }

  /* ---------- Päiväkirja ---------- */
  let shown = 40;
  const standalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent), isAndroid = /Android/.test(navigator.userAgent);
  /* Android tarjoaa asennuksen tapahtumana; ilman sitä näytetään ohje valikosta. */
  let installer = null;
  const refreshHome = () => { if (loaded && ['', '#/'].includes(location.hash)) render(true); };
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installer = e; refreshHome(); });
  addEventListener('appinstalled', () => { installer = null; toast('Sovellus asennettu. Avaa se jatkossa kuvakkeesta.', 5000); });
  function vHome() {
    const done = doneList().sort((a, b) => M.byTime(b, a)), drafts = workouts.filter((w) => w.draft).sort((a, b) => M.byTime(b, a));
    let h = `<h1>Harjoituspäiväkirja</h1>`;
    if (isIOS && !standalone() && !window.seedDemo) h += `<div class="notice"><b>Lisää sovellus Koti-valikkoon ennen kirjaamista</b><p class="small">Paina Safarin jakopainiketta ja valitse ”Lisää Koti-valikkoon”. Selaimessa kirjatut tiedot eivät siirry asennettuun sovellukseen.</p></div>`;
    if (isAndroid && !standalone() && !window.seedDemo) h += `<div class="notice"><b>Asenna sovellus puhelimeen</b>${installer ? '<p class="small">Saat kuvakkeen aloitusnäytölle, ja sovellus toimii myös ilman verkkoa.</p><button class="btn pri" data-act="install">Asenna</button>' : '<p class="small">Avaa Chromen valikko (kolme pistettä) ja valitse ”Asenna sovellus” tai ”Lisää aloitusnäytölle”. Jos olet jo asentanut sovelluksen, avaa se kuvakkeesta.</p>'}</div>`;
    const stale = done.length >= 3 && (meta.changed || 0) > (meta.backup || 0) && Date.now() - (meta.backup || done[done.length - 1].created) > 14 * 864e5;
    if (stale) h += `<div class="notice"><b>Varmuuskopio puuttuu</b><p class="small">Edellisestä varmuuskopiosta on yli kaksi viikkoa. Tiedot ovat vain tässä puhelimessa.</p><button class="btn pri" data-act="backup">Tee varmuuskopio</button></div>`;
    h += `<button class="btn pri full" data-act="new" data-date="${today()}">Lisää harjoitus</button>`;
    if (drafts.length) h += `<h2>Kesken</h2><div class="list">${drafts.map((w) => item(w, true)).join('')}</div>`;
    if (!done.length) return h + `<div class="empty">Tehdyt harjoitukset näkyvät täällä.</div>`;
    const wk = M.summarize(M.between(workouts, M.weekStart(today()), M.addDays(M.weekStart(today()), 6)), sportOf).total;
    h += `<h2>Tämä viikko</h2><div class="stats"><div><span>Harjoituksia</span><b>${wk.n}</b></div><div><span>Kesto</span><b>${M.fmtTotal(wk.dur) || '0 s'}</b></div><div><span>Matka</span><b>${M.fmtDist(wk.dist)}</b></div></div>`;
    let day = '';
    for (const w of done.slice(0, shown)) {
      if (w.date !== day) { if (day) h += '</div>'; day = w.date; h += `<h3>${day === today() ? 'Tänään' : day === M.addDays(today(), -1) ? 'Eilen' : M.fmtDay(day)}</h3><div class="list">`; }
      h += item(w);
    }
    h += '</div>';
    if (done.length > shown) h += `<button class="btn full" data-act="more">Näytä vanhempia</button>`;
    return h;
  }

  /* ---------- Kalenteri ---------- */
  let calMonth = null, calDay = null;
  function vCal() {
    calDay = calDay || today(); calMonth = calMonth || M.monthStart(calDay);
    const end = M.monthEnd(calMonth), by = {};
    for (const w of M.between(workouts, calMonth, end)) (by[w.date] = by[w.date] || []).push(w);
    let c = M.DAYS.map((d) => `<div class="dow">${d}</div>`).join('') + '<span></span>'.repeat(M.weekday(calMonth));
    for (let d = calMonth; d <= end; d = M.addDays(d, 1)) {
      const l = by[d] || [];
      const dots = l.length > 3 ? `${l.length} kpl` : l.map((w) => `<i style="--c:var(--c${sportOf(w.sportId).color})"></i>`).join('');
      c += `<button data-act="day" data-v="${d}" class="${l.length ? 'has' : ''} ${d === today() ? 'today' : ''}" aria-pressed="${d === calDay}" aria-label="${M.fmtDate(d)}, ${l.length} harjoitusta">${Number(d.slice(8))}<span class="dots">${dots}</span></button>`;
    }
    const l = workouts.filter((w) => w.date === calDay).sort(M.byTime);
    return `<h1>Kalenteri</h1>${stepper('cal', Report.label('month', calMonth))}<div class="cal">${c}</div>
      <h2>${esc(M.fmtDay(calDay))}</h2>${l.length ? `<div class="list">${l.map((w) => item(w)).join('')}</div>` : '<p class="muted">Ei harjoituksia.</p>'}
      <div class="row">${calDay <= today() ? `<button class="btn pri" data-act="new" data-date="${calDay}">Lisää harjoitus</button>` : ''}${l.some((w) => !w.draft) ? `<button class="btn" data-act="go" data-v="#/raportit/day/${calDay}">Päiväraportti</button>` : ''}</div>`;
  }
  const stepper = (id, t) => `<div class="step"><button class="btn" data-act="step" data-id="${id}" data-v="-1" aria-label="Edellinen">‹</button><span>${esc(t)}</span><button class="btn" data-act="step" data-id="${id}" data-v="1" aria-label="Seuraava">›</button></div>`;

  /* ---------- Lomake ---------- */
  const val = (n) => (n == null ? '' : String(n).replace('.', ','));
  const inp = (f, v, unit, mode, ph) => `<div class="unit"><input data-f="${f}" inputmode="${mode || 'decimal'}" autocomplete="off" value="${esc(v)}" placeholder="${esc(ph || '')}" aria-label="${esc(ph || unit)}"><span>${unit}</span></div>`;
  function durInp(path, sec, parts) {
    let r = sec == null ? null : Math.round(sec * 100) / 100, out = '';
    for (const [p, k, u] of [['h', 3600, 'h'], ['m', 60, 'min'], ['s', 1, 's']]) {
      if (!parts.includes(p)) continue;
      let v = '';
      if (r != null) { v = p === 's' ? Math.round(r * 100) / 100 : Math.floor(r / k); r -= v * k; if (!v) v = ''; }
      out += `<div class="unit"><input data-p="${k}" inputmode="${p === 's' ? 'decimal' : 'numeric'}" autocomplete="off" value="${val(v)}" data-u="${p}" aria-label="${{ h: 'tuntia', m: 'minuuttia', s: 'sekuntia' }[p]}"><span>${u}</span></div>`;
    }
    return `<div class="dur" data-dur="${path}">${out}</div>`;
  }
  const fld = (l, h, wide) => `<div class="${wide ? 'wide' : ''}" role="group" aria-label="${esc(l)}"><span class="lbl">${esc(l)}</span>${h}</div>`;
  const inMeters = (s) => s.pace === 'm100';

  function placeSelect(w) {
    const l = places.filter((x) => !x.hidden || x.id === w.placeId).sort(M.byName);
    return `<select data-f="placeId"><option value="">Ei valittu</option>${l.map((x) => `<option value="${x.id}" ${x.id === w.placeId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}<option value="+">Lisää uusi paikka…</option></select>`;
  }
  function vForm(id) {
    if (!cur || cur.id !== id) {
      const w = workouts.find((x) => x.id === id);
      if (!w) return '<h1>Harjoitusta ei löytynyt</h1><a class="link" href="#/">Takaisin päiväkirjaan</a>';
      cur = w;
    }
    const w = cur, s = sportOf(w.sportId), opts = live().includes(s) ? live() : [s, ...live()];
    let h = `<div class="row between"><button class="link" data-act="back">‹ Takaisin</button><span class="muted small">${w.draft ? 'Kesken, tallentuu itsestään' : 'Muutokset tallentuvat itsestään'}</span></div>
      <div class="row" style="margin-bottom:4px">${badge(s)}<h1 style="margin:0">${esc(s.name)}</h1></div>
      <div class="fields">${fld('Päivä', `<input type="date" data-f="date" value="${w.date}" max="${today()}" required>`)}${fld('Kellonaika', `<input type="time" data-f="time" value="${w.time}">`)}
      ${s.mode === 'rest' ? '' : fld('Harjoituspaikka', placeSelect(w), true)}<label class="wide check"><input type="checkbox" data-f="academy" ${w.academy ? 'checked' : ''}>${s.mode === 'rest' ? 'Akatemiaharjoitus jäi väliin' : 'Akatemiaharjoitus'}</label>${s.mode === 'rest' ? '<p class="wide muted small" style="margin:0">Jos akatemiaharjoitus jäi väliin, kirjoita syy muistiinpanoihin. Se tulee akatemiaraporttiin.</p>' : ''}${s.mode === 'rest' ? '' : fld('Kesto', durInp('dur', w.dur, 'hms'), true)}`;
    const dist = (label) => fld(label, inMeters(s) ? inp('dist', val(w.dist), 'm') : inp('distKm', val(w.dist == null ? null : Math.round(w.dist) / 1000), 'km'));
    const hr = fld('Keskisyke', inp('hr', val(w.hr), 'bpm', 'numeric'));
    if (s.mode === 'endurance') h += dist('Matka') + hr + `<div class="wide muted" id="derived"></div>`;
    if (s.mode === 'intervals') {
      const v = w.intervals;
      h += fld('Vetojen määrä', inp('intervals.count', val(v.count), 'kpl', 'numeric')) + fld('Vedon matka', inp('intervals.dist', val(v.dist), 'm')) +
        fld('Vedon tavoiteaika', durInp('intervals.secs', v.secs, 'ms')) + fld('Palautus', durInp('intervals.rest', v.rest, 'ms')) +
        dist('Matka yhteensä (valinnainen)') + hr + `</div><div id="results">${results()}</div><div class="fields">`;
    }
    if (s.mode === 'sets') h += hr + '</div><h2>Liikkeet</h2>' + w.exercises.map(exBlock).join('') + '<button class="btn full" data-act="addex">Lisää liike</button><div class="fields">';
    if (s.mode === 'free') h += hr + fld('Sisältö', `<textarea data-f="content">${esc(w.content)}</textarea>`, true);
    if (s.mode !== 'rest') h += fld('Rasittavuus (1 kevyt, 10 raskain)', `<div class="scale">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `<button data-act="pick" data-f="rpe" data-v="${n}" aria-pressed="${w.rpe === n}">${n}</button>`).join('')}</div>`, true);
    h += fld('Fiilis', `<div class="scale f">${[1, 2, 3, 4, 5].map((n) => `<button data-act="pick" data-f="feeling" data-v="${n}" aria-pressed="${w.feeling === n}">${M.FEELINGS[n]}</button>`).join('')}</div>`, true) +
      fld('Muistiinpanot', `<textarea data-f="notes">${esc(w.notes)}</textarea>`, true) +
      fld('Laji', `<select data-f="sportId">${opts.map((o) => `<option value="${o.id}" ${o === s ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</select>`, true) + '</div>';
    h += `<button class="btn pri full" data-act="finish">${!w.draft ? 'Valmis' : s.mode === 'rest' ? 'Tallenna merkintä' : 'Merkitse tehdyksi'}</button><div class="row" style="margin-top:10px">${w.draft ? '' : '<button class="btn" data-act="wreport">Raportti</button>'}<button class="btn danger" data-act="delw">Poista harjoitus</button></div>`;
    return h;
  }
  function derive() {
    const e = $('#derived'); if (!e || !cur) return;
    const s = sportOf(cur.sportId), p = M.fmtPace(cur, s);
    e.textContent = p ? `${s.pace === 'kmh' ? 'Keskinopeus' : 'Keskivauhti'} ${p}` : '';
    e.hidden = !p;
  }
  function results() {
    const v = cur.intervals, n = v.count || 0;
    if (!n) return '<p class="muted small">Anna vetojen määrä, niin voit kirjata ajat.</p>';
    let h = `<details ${v.results.some((x) => x != null) ? 'open' : ''}><summary>Vetojen ajat (valinnainen)</summary><div class="fields" style="margin-top:4px">`;
    for (let i = 0; i < n; i++) h += fld(`${i + 1}. veto`, durInp('intervals.results.' + i, v.results[i], 'ms'), true);
    return h + '</div></details>';
  }
  function exBlock(x, i) {
    const p = M.previousExercise(workouts, cur, x.exId);
    return `<section class="ex"><div class="row between"><span class="name">${esc(exName(x.exId))}</span><button class="x" data-act="delex" data-i="${i}" aria-label="Poista liike ${esc(exName(x.exId))}">×</button></div>
      ${p ? `<div class="prev"><span>${M.fmtDate(p.w.date)}: ${esc(M.fmtSets(p.ex))}</span>${x.sets.some(M.setFilled) ? '' : `<button class="link" data-act="useprev" data-i="${i}">Käytä samoja</button>`}</div>` : ''}
      ${x.sets.map((q, k) => `<div class="set ${x.timed ? 't' : ''}"><span class="no">${k + 1}</span>${x.timed ? durInp(`exercises.${i}.sets.${k}.secs`, q.secs, 'ms') : inp(`exercises.${i}.sets.${k}.reps`, val(q.reps), 'x', 'numeric', 'Toistot')}${inp(`exercises.${i}.sets.${k}.weight`, val(q.weight), 'kg', 'decimal', x.timed ? 'Lisä' : 'Paino')}<button class="x" data-act="delset" data-i="${i}" data-k="${k}" aria-label="Poista sarja ${k + 1}">×</button></div>`).join('')}
      <button class="link" data-act="addset" data-i="${i}">Lisää sarja</button></section>`;
  }
  function setPath(o, path, v) { const k = path.split('.'); const l = k.pop(); k.reduce((a, x) => a[x], o)[l] = v; }

  view.addEventListener('input', (ev) => {
    const el = ev.target, dur = el.closest('[data-dur]');
    if (cur && location.hash.startsWith('#/w/')) {
      if (dur) {
        let any = false, sum = 0;
        dur.querySelectorAll('input').forEach((i) => { const n = M.parseNum(i.value); if (n != null) { any = true; sum += n * Number(i.dataset.p); } });
        const path = dur.dataset.dur;
        if (path.startsWith('intervals.results.')) while (cur.intervals.results.length <= Number(path.split('.')[2])) cur.intervals.results.push(null);
        setPath(cur, path, any ? sum : null); changed(); derive(); return;
      }
      const f = el.dataset.f; if (!f) return;
      if (f === 'date') { if (!M.isDate(el.value)) return; cur.date = el.value; }
      else if (f === 'academy') cur.academy = el.checked;
      else if (f === 'placeId') { if (el.value === '+') { el.value = cur.placeId || ''; return placeDlg(); } cur.placeId = el.value || null; }
      else if (f === 'distKm') { const n = M.parseNum(el.value); cur.dist = n == null ? null : Math.round(n * 1000); }
      else if (f === 'sportId') {
        /* ruudun merkitys vaihtuu, kun vaihdetaan harjoituksen ja harjoittelemattoman päivän välillä */
        if ((sportOf(el.value).mode === 'rest') !== (sportOf(cur.sportId).mode === 'rest')) cur.academy = M.academyDefault(el.value);
        cur.sportId = el.value;
      } else if (['time', 'content', 'notes'].includes(f)) cur[f] = el.value;
      else {
        let n = M.parseNum(el.value);
        if (n != null && (f === 'hr' || f.endsWith('.reps') || f.endsWith('.count'))) n = Math.round(n);
        if (f.endsWith('.count') && n > 200) n = 200;
        if (f === 'hr' && n > 300) n = null;
        setPath(cur, f, n);
      }
      changed(); derive();
      if (f === 'intervals.count') $('#results').innerHTML = results();
      if (f === 'sportId') render(true);
      return;
    }
    if (el.id === 'fname') {
      const f = { ...meta.files }, k = el.dataset.key, v = Report.fileName(el.value, '');
      delete f[k]; if (v && v !== el.dataset.def) f[k] = v;
      setMeta('files', Object.fromEntries(Object.entries(f).slice(-100))); return;
    }
    if (el.dataset.period) {
      const k = el.dataset.period; if (k !== 'name' && !M.isDate(el.value)) return;
      setMeta('period', { ...period(), [k]: el.value }); if (k !== 'name') $('#acad').innerHTML = academyBody(); return;
    }
    if (el.dataset.profile) { setMeta('profile-' + el.dataset.profile, el.value.slice(0, 80)); return; }
    if (el.id === 'nick') { setMeta('nick', el.value.slice(0, 30)); return; }
    if (el.dataset.set) { st[el.dataset.set] = el.value; render(true); }
    if (el.id === 'rdate' && M.isDate(el.value)) location.replace(`#/raportit/${rep.kind}/${el.value}`);
  });

  function touched(w) {
    return w.placeId || w.academy !== M.academyDefault(w.sportId) || w.dur != null || w.dist != null || w.hr != null || w.rpe || w.feeling || w.content || w.notes || w.exercises.length || w.intervals.count || w.intervals.dist || w.intervals.secs || w.intervals.rest;
  }
  async function leaveForm() {
    if (!cur) return;
    const w = cur;
    if (w.draft && !touched(w)) {
      clearTimeout(saveT); saveT = null; cur = null;
      if (workouts.includes(w)) { workouts = workouts.filter((x) => x !== w); await DB.del('workouts', w.id).catch(fail); }
    } else { const p = flush(); cur = null; await p; }
  }

  /* ---------- Seuranta ---------- */
  const st = { weeks: '12', sport: '', ex: '' };
  function vStats() {
    const n = Number(st.weeks), from = M.addDays(M.weekStart(today()), -7 * (n - 1));
    const all = M.between(workouts, from, today()), used = live().concat(sports.filter((s) => s.hidden && all.some((w) => w.sportId === s.id)));
    const sp = used.find((s) => s.id === st.sport), list = sp ? all.filter((w) => w.sportId === sp.id) : all;
    let h = `<h1>Seuranta</h1>${seg('weeks', [['12', '12 viikkoa'], ['26', 'Puoli vuotta'], ['52', 'Vuosi']], st.weeks)}
      <label for="fs">Laji</label><select id="fs" data-set="sport"><option value="">Kaikki lajit</option>${used.map((s) => `<option value="${s.id}" ${s === sp ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>`;
    if (!list.length) return h + '<div class="empty">Ei harjoituksia tällä jaksolla.</div>';
    const t = M.summarize(list, sportOf).total;
    h += `<div class="stats" style="margin-top:14px"><div><span>Harjoituksia</span><b>${t.n}</b></div><div><span>Kesto</span><b>${M.fmtTotal(t.dur)}</b></div>${t.rest ? `<div><span>Ei harj.</span><b>${t.rest}</b></div>` : ''}${t.academy ? `<div><span>Akatemia</span><b>${t.academy}</b></div>` : ''}${t.missed ? `<div><span>Akat. väliin</span><b>${t.missed}</b></div>` : ''}${t.dist ? `<div><span>Matka</span><b>${M.fmtDist(t.dist)}</b></div>` : ''}${t.rpe ? `<div><span>Rasitus ka.</span><b>${M.fmtNum(t.rpe, 1)}</b></div>` : ''}</div>`;
    const weeks = Array.from({ length: n }, (_, i) => {
      const a = M.addDays(from, 7 * i), s = M.summarize(M.between(list, a, M.addDays(a, 6)), sportOf).total, k = M.isoWeek(a);
      return { x: i, s, tick: 'vk ' + k.week, label: `Viikko ${k.week}/${k.year}` };
    });
    const bar = (title, unit, f) => `<h2>${title}</h2><div class="panel">${Chart.chart({ type: 'bar', title, head: ['Viikko', unit], points: weeks.map((w) => ({ ...w, v: f(w.s) })), fmt: (v) => `${M.fmtNum(v, 1)} ${unit}`, axis: (v) => M.fmtNum(v, 1) })}</div>`;
    if (t.dur) h += bar('Kesto viikossa (h)', 'h', (s) => s.dur / 3600);
    if (t.dist) h += bar('Matka viikossa (km)', 'km', (s) => s.dist / 1000);
    const day = (w) => ({ x: M.fromISO(w.date).getTime(), tick: M.fmtDate(w.date).replace(/\d{4}$/, ''), label: M.fmtDate(w.date) });
    if (sp && sp.mode === 'endurance') {
      const pts = list.filter((w) => M.paceValue(w, sp)).map((w) => ({ ...day(w), v: M.paceValue(w, sp) })), k = sp.pace === 'kmh';
      if (pts.length > 1) h += `<h2>${k ? 'Keskinopeus' : 'Keskivauhti'} (${M.PACES[sp.pace]})</h2><div class="panel">${k ? '' : '<p class="small muted">Ylempänä on nopeampi.</p>'}${Chart.chart({ type: 'line', invert: !k, title: 'Vauhdin kehitys', head: ['Päivä', 'Vauhti'], points: pts, fmt: (v) => M.fmtPaceValue(v, sp), axis: (v) => (k ? M.fmtNum(v, 1) : M.fmtClock(v)) })}</div>`;
    }
    if (sp && sp.mode === 'intervals') {
      const pts = list.filter((w) => M.intervalStats(w.intervals)), ds = [...new Set(pts.map((w) => w.intervals.dist))];
      for (const d of ds) {
        const l = pts.filter((w) => w.intervals.dist === d); if (l.length < 2) continue;
        h += `<h2>Vetojen keskiaika${d ? ', ' + M.fmtDist(d) : ''}</h2><div class="panel"><p class="small muted">Ylempänä on nopeampi.</p>${Chart.chart({ type: 'line', invert: true, title: 'Vetojen keskiaika', head: ['Päivä', 'Keskiaika'], points: l.map((w) => ({ ...day(w), v: M.intervalStats(w.intervals).avg })), fmt: M.fmtTime })}</div>`;
      }
    }
    const count = {};
    list.filter((w) => sportOf(w.sportId).mode === 'sets').forEach((w) => new Set(w.exercises.filter((x) => x.sets.some(M.setFilled)).map((x) => x.exId)).forEach((id) => { count[id] = (count[id] || 0) + 1; }));
    const ids = Object.keys(count).sort((a, b) => count[b] - count[a] || exName(a).localeCompare(exName(b), 'fi'));
    if (ids.length) {
      const id = ids.includes(st.ex) ? st.ex : ids[0];
      const recs = list.map((w) => ({ w, sets: w.exercises.filter((x) => x.exId === id).flatMap((x) => x.sets.map((q) => ({ ...q, timed: x.timed }))) })).filter((r) => r.sets.some(M.setFilled));
      const key = recs.some((r) => r.sets.some((q) => q.weight)) ? 'weight' : recs.some((r) => r.sets.some((q) => q.timed && q.secs)) ? 'secs' : 'reps';
      const pts = recs.map((r) => ({ ...day(r.w), v: Math.max(...r.sets.map((q) => q[key] || 0)) })).filter((p) => p.v);
      const f = { weight: (v) => M.fmtNum(v) + ' kg', secs: M.fmtDur, reps: (v) => M.fmtNum(v) + ' toistoa' }[key], name = { weight: 'Raskain paino', secs: 'Pisin aika', reps: 'Eniten toistoja' }[key];
      h += `<h2>Liikkeen kehitys</h2><label for="fe">Liike</label><select id="fe" data-set="ex">${ids.map((x) => `<option value="${x}" ${x === id ? 'selected' : ''}>${esc(exName(x))}</option>`).join('')}</select>`;
      if (pts.length) {
        const best = pts.reduce((a, b) => (b.v > a.v ? b : a));
        h += `<div class="panel"><b>${name}</b> <span class="muted small">jakson paras ${f(best.v)}, ${best.label}</span>${Chart.chart({ type: 'line', title: name, head: ['Päivä', name], points: pts, fmt: f, axis: (v) => M.fmtNum(v) })}</div>`;
      }
    }
    return h;
  }

  /* ---------- Raportit ---------- */
  const KINDS = [['day', 'Päivä'], ['week', 'Viikko'], ['month', 'Kuukausi'], ['academy', 'Akatemia']];
  const period = () => meta.period || { from: M.monthStart(today()), to: today(), name: '' };
  const periodText = (p) => { const d = `${M.fmtDate(p.from)}–${M.fmtDate(p.to)}`; return p.name.trim() ? `${p.name.trim()} (${d})` : d; };
  const profile = () => ({ name: meta['profile-name'], sport: meta['profile-sport'], school: meta['profile-school'] });
  /* Tiedostonimi muistetaan raporttikohtaisesti (uusimmat 100). */
  const fileKey = (r) => (rep.kind === 'workout' ? 'w-' + rep.key : r.file);
  const named = (r) => { r.file = Report.fileName((meta.files || {})[fileKey(r)], r.file); return r; };
  const fileField = (r) => `<label for="fname">Tiedoston nimi</label><input id="fname" data-key="${esc(fileKey(r))}" data-def="${esc(r.file)}" maxlength="80" autocomplete="off" autocapitalize="off" value="${esc(named({ ...r }).file)}"><p class="muted small">Pääte lisätään itsestään. Tyhjä kenttä palauttaa oletusnimen.</p>`;
  function vAcademy() {
    const p = period();
    return `<h1>Raportit</h1>${seg('rkind', KINDS, 'academy')}<div class="fields">
      ${fld('Jakso alkaa', `<input type="date" data-period="from" value="${p.from}">`)}${fld('Jakso päättyy', `<input type="date" data-period="to" value="${p.to}">`)}
      ${fld('Jakson nimi (valinnainen)', `<input data-period="name" maxlength="40" autocomplete="off" value="${esc(p.name)}">`, true)}</div><div id="acad">${academyBody()}</div>`;
  }
  /* Piirretään erikseen, jotta päivämäärän valinta ei keskeydy. */
  function academyBody() {
    const p = period(), tpl = meta.template;
    if (p.from > p.to) return '<div class="notice"><b>Tarkista jakso</b><p class="small">Jakso päättyy ennen kuin se alkaa.</p></div>';
    const r = Report.academy(workouts, p.from, p.to, ctx), i = profile();
    const lack = [['name', 'nimi'], ['sport', 'laji'], ['school', 'oppilaitos']].filter(([k]) => !(i[k] || '').trim()).map((x) => x[1]);
    let h = tpl ? fileField(r) + '<button class="btn pri full" data-act="apdf">Tallenna PDF</button>'
      : '<div class="notice"><b>Raporttipohja puuttuu</b><p class="small">Tuo valmentajalta tai akatemialta saamasi pohjatiedosto. Se tehdään vain kerran.</p><button class="btn pri" data-act="tpl">Tuo raporttipohja</button></div>';
    if (lack.length) h += `<div class="notice"><b>Omia tietoja puuttuu: ${lack.join(', ')}</b><p class="small">Puuttuvat kohdat jäävät raporttiin tyhjiksi.</p><button class="btn" data-act="go" data-v="#/asetukset">Täydennä asetuksissa</button></div>`;
    const bad = r.rows.filter((x) => x.missing).length;
    h += `<h2>Akatemiaharjoitukset</h2>${bad ? `<p class="small">Tietoja puuttuu ${bad} merkinnästä. Täydennä painamalla riviä.</p>` : ''}`;
    if (!r.rows.length) return h + '<div class="empty">Jaksolla ei ole merkintöjä, joissa akatemiaharjoitus on valittuna.</div>';
    return h + `<div class="list">${r.rows.map((x) => `<a class="item" href="#/w/${x.id}"><span class="g"><b>${esc(x.text)}</b><span class="sub">${esc([x.date, x.place].filter(Boolean).join(' · '))}</span>${x.missing ? `<span class="sub warn">${x.missing}</span>` : ''}</span></a>`).join('')}</div>`;
  }
  let rep = { kind: 'week', key: null };
  function vReport(kind, key) {
    if (kind) rep = { kind, key };
    if (!rep.key || (rep.kind !== 'workout' && !M.isDate(rep.key))) rep = { kind: ['day', 'week', 'month', 'academy'].includes(rep.kind) ? rep.kind : 'week', key: today() };
    if (rep.kind === 'academy') return vAcademy();
    const r = Report.build(rep.kind, rep.key, workouts, ctx);
    let h = rep.kind === 'workout' ? `<button class="link" data-act="hback">‹ Takaisin</button>` : `<h1>Raportit</h1>${seg('rkind', KINDS, rep.kind)}
      ${stepper('rep', Report.label(rep.kind, rep.key))}<label for="rdate">Valitse päivä</label><input type="date" id="rdate" value="${rep.key}">`;
    if (!r) return h + '<div class="empty">Harjoitusta ei löytynyt.</div>';
    if (!r.workouts.length) return h + '<div class="empty">Ei harjoituksia tällä jaksolla.</div>';
    h += `<div style="margin-top:14px">${fileField(r)}</div><div class="row" style="margin:14px 0"><button class="btn pri" data-act="pdf">PDF</button><button class="btn pri" data-act="xlsx">Excel</button></div>`;
    if (rep.kind === 'workout') h += `<h1>${esc(r.title)}</h1><p class="muted">${esc(r.subtitle)}</p>`;
    if (r.nick) h += `<p class="muted">Nimimerkki: ${esc(r.nick)}</p>`;
    for (const s of r.sections) {
      if (s.wide) continue; /* näytöllä harjoitukset näkyvät listana */
      if (s.title) h += `<h2>${esc(s.title)}</h2>`;
      if (s.type === 'text') h += `<div class="panel pre">${esc(s.text)}</div>`;
      else if (s.rows.length) h += `<div class="panel scroll"><table>${s.head ? `<tr>${s.head.map((t, i) => `<th class="${s.num.includes(i) ? 'n' : ''}">${esc(t)}</th>`).join('')}</tr>` : ''}${s.rows.map((row) => `<tr>${row.map((c, i) => `<td class="${s.type === 'kv' ? (i ? 'n' : 'muted') : s.num.includes(i) ? 'n' : ''}">${esc(c)}</td>`).join('')}</tr>`).join('')}</table></div>`;
    }
    if (rep.kind === 'week' || rep.kind === 'month') h += `<h2>Harjoitukset</h2><p class="muted small">Avaa harjoituksen oma raportti painamalla riviä.</p><div class="list">${r.workouts.map((w) => item(w, true).replace('#/w/', '#/raportit/workout/')).join('')}</div>`;
    return h;
  }

  /* ---------- Asetukset ---------- */
  /* Omat tiedot: vain akatemiaraporttiin, ei muihin raportteihin eikä varmuuskopioon. */
  const PROFILE = [['name', 'Nimi'], ['sport', 'Laji'], ['school', 'Oppilaitos']];
  function vSettings() {
    const li = (s) => `<button class="item" data-act="sport" data-id="${s.id}">${badge(s)}<span class="g"><b>${esc(s.name)}</b><span class="sub">${M.MODES[s.mode]}${s.hidden ? ', piilotettu' : ''}</span></span><span class="end">Muokkaa</span></button>`;
    return `<h1>Asetukset</h1><h2>Omat tiedot</h2><div class="panel">${PROFILE.map(([k, l]) => `<label for="pf-${k}">${l}</label><input id="pf-${k}" data-profile="${k}" maxlength="80" autocomplete="off" value="${esc(meta['profile-' + k])}" style="margin-bottom:12px">`).join('')}<p class="muted small" style="margin-bottom:0">Vapaaehtoisia. Tiedot näkyvät vain akatemiaraportissa. Ne eivät tallennu varmuuskopioon.</p></div>
      <h2>Nimimerkki</h2><div class="panel"><label for="nick">Nimimerkki (valinnainen)</label><input id="nick" maxlength="30" autocomplete="off" value="${esc(meta.nick)}"><p class="muted small">Näkyy raporteissa ja niiden tiedostonimissä, jotta valmentaja tietää, kenen raportti on. Tallentuu itsestään.</p></div>
      <h2>Varmuuskopio</h2><div class="panel"><p style="margin-top:0">Tiedot ovat vain tässä laitteessa. Tallenna varmuuskopio esimerkiksi iCloud Driveen.</p>
      <p class="muted small">${meta.backup ? `Edellinen varmuuskopio ${M.fmtDate(M.toISO(new Date(meta.backup)))}` : 'Varmuuskopiota ei ole vielä tehty.'}</p>
      <div class="row"><button class="btn pri" data-act="backup">Tee varmuuskopio</button><button class="btn" data-act="restore">Palauta</button></div><input type="file" id="bfile" accept=".json,application/json" hidden></div>
      <h2>Akatemiaraportin pohja</h2><div class="panel"><p style="margin-top:0">${meta.template ? `Käytössä: ${esc(meta.template.title)}` : 'Pohjaa ei ole tuotu.'}</p><div class="row"><button class="btn" data-act="tpl">${meta.template ? 'Vaihda pohja' : 'Tuo raporttipohja'}</button>${meta.template ? '<button class="btn danger" data-act="tpldel">Poista pohja</button>' : ''}</div></div>
      <h2>Lajit</h2><div class="list">${[...sports].sort((a, b) => a.hidden - b.hidden || a.order - b.order).map(li).join('')}</div><button class="btn full" data-act="sport">Lisää laji</button>
      <h2>Liikkeet</h2><div class="list">${[...exercises].sort((a, b) => a.hidden - b.hidden || a.name.localeCompare(b.name, 'fi')).map((x) => `<button class="item" data-act="exedit" data-id="${x.id}"><span class="g"><b>${esc(x.name)}</b><span class="sub">${x.timed ? 'Aika' : 'Toistot'}${x.hidden ? ', piilotettu' : ''}</span></span><span class="end">Muokkaa</span></button>`).join('')}</div><button class="btn full" data-act="exedit">Lisää liike</button>
      <h2>Harjoituspaikat</h2><div class="list">${[...places].sort((a, b) => a.hidden - b.hidden || M.byName(a, b)).map((x) => `<button class="item" data-act="place" data-id="${x.id}"><span class="g"><b>${esc(x.name)}</b>${x.hidden ? '<span class="sub">piilotettu</span>' : ''}</span><span class="end">Muokkaa</span></button>`).join('')}</div><button class="btn full" data-act="place">Lisää paikka</button>
      <h2>Tiedot</h2><p class="muted small">${doneList().length} harjoitusta tallennettu.</p><button class="btn danger full" data-act="wipe">Poista kaikki tiedot</button>`;
  }

  /* ---------- Valintaikkunat ---------- */
  function open(html) { dlg.innerHTML = html; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; }
  const close = () => dlg.open && dlg.close();
  const cancel = '<button class="btn" data-act="close">Peruuta</button>';
  dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });

  let pend = null;
  function pickSport(date) {
    pend = date;
    open(`<h2>Valitse laji</h2><div class="list">${live().map((s) => `<button class="item" data-act="start" data-id="${s.id}">${badge(s)}<span class="g"><b>${esc(s.name)}</b><span class="sub">${M.MODE_HELP[s.mode]}</span></span></button>`).join('')}</div><div class="row"><button class="btn" data-act="sport">Lisää uusi laji</button>${cancel}</div>`);
  }
  let ed = null;
  function sportDlg(id) {
    const s = sports.find((x) => x.id === id);
    ed = s ? { ...s } : { id: M.uid(), name: '', short: '', mode: 'endurance', color: 1, pace: 'km', hidden: false, order: Math.max(-1, ...sports.map((x) => x.order)) + 1 };
    ed.isNew = !s; drawSport();
  }
  function drawSport() {
    const usedMode = !ed.isNew && workouts.some((w) => w.sportId === ed.id);
    open(`<h2>${ed.isNew ? 'Uusi laji' : 'Muokkaa lajia'}</h2><label for="sn">Nimi</label><input id="sn" data-e="name" maxlength="40" value="${esc(ed.name)}">
      <h3>Kirjaustapa</h3>${usedMode ? `<p>${M.MODES[ed.mode]} <span class="muted small">(ei voi vaihtaa, koska lajilla on merkintöjä)</span></p>` : `<div class="list">${Object.keys(M.MODES).map((m) => `<label class="item" style="margin:0;color:var(--ink)"><input type="checkbox" data-act="smode" data-v="${m}" ${ed.mode === m ? 'checked' : ''}><span class="g"><b>${M.MODES[m]}</b><span class="sub">${M.MODE_HELP[m]}</span></span></label>`).join('')}</div>`}
      ${ed.mode === 'endurance' ? `<h3>Vauhdin yksikkö</h3>${seg('space', Object.entries(M.PACES), ed.pace)}` : ''}
      <h3>Väri</h3><div class="swatches">${[1, 2, 3, 4, 5, 6, 7, 8].map((c) => `<button data-act="scolor" data-v="${c}" style="--c:var(--c${c})" aria-label="Väri ${c}" aria-pressed="${ed.color === c}"></button>`).join('')}</div>
      <h3>Lyhenne (enintään 2 merkkiä)</h3><input data-e="short" maxlength="2" value="${esc(ed.short)}" aria-label="Lyhenne">
      ${ed.isNew ? '' : `<label class="row" style="margin:16px 0;color:var(--ink);font-size:17px"><input type="checkbox" data-e="hidden" ${ed.hidden ? 'checked' : ''}>Piilota laji. Vanhat merkinnät säilyvät.</label>`}
      <div class="row" style="margin-top:18px"><button class="btn pri" data-act="ssave">Tallenna</button>${cancel}</div>`);
  }
  function exDlg(id) {
    const x = exOf(id); ed = x ? { ...x } : { id: M.uid(), name: '', timed: false, hidden: false }; ed.isNew = !x;
    open(`<h2>${x ? 'Muokkaa liikettä' : 'Uusi liike'}</h2><label for="en">Nimi</label><input id="en" data-e="name" maxlength="60" value="${esc(ed.name)}">
      <label class="row" style="margin:16px 0;color:var(--ink);font-size:17px"><input type="checkbox" data-e="timed" ${ed.timed ? 'checked' : ''}>Kirjataan aika toistojen sijaan</label>
      ${x ? `<label class="row" style="margin:16px 0;color:var(--ink);font-size:17px"><input type="checkbox" data-e="hidden" ${ed.hidden ? 'checked' : ''}>Piilota liike. Vanhat merkinnät säilyvät.</label>` : ''}
      <div class="row"><button class="btn pri" data-act="esave">Tallenna</button>${cancel}</div>`);
  }
  function placeDlg(id) {
    const x = places.find((p) => p.id === id); ed = x ? { ...x } : { id: M.uid(), name: '', hidden: false }; ed.isNew = !x;
    open(`<h2>${x ? 'Muokkaa paikkaa' : 'Uusi harjoituspaikka'}</h2><label for="pn">Nimi</label><input id="pn" data-e="name" maxlength="60" value="${esc(ed.name)}">
      ${x ? `<label class="check" style="margin:16px 0"><input type="checkbox" data-e="hidden" ${ed.hidden ? 'checked' : ''}>Piilota paikka. Vanhat merkinnät säilyvät.</label>` : ''}
      <div class="row" style="margin-top:16px"><button class="btn pri" data-act="psave">Tallenna</button>${cancel}</div>`);
  }
  function pickEx() {
    open(`<h2>Lisää liike</h2><input id="exq" placeholder="Hae tai kirjoita uusi liike" autocomplete="off" aria-label="Hae liikettä"><div id="exl"></div><div class="row">${cancel}</div>`); drawEx();
  }
  function drawEx() {
    const q = $('#exq').value.trim(), l = q.toLocaleLowerCase('fi');
    const m = exercises.filter((x) => !x.hidden && x.name.toLocaleLowerCase('fi').includes(l)).sort((a, b) => a.name.localeCompare(b.name, 'fi'));
    const same = exercises.some((x) => !x.hidden && x.name.toLocaleLowerCase('fi') === l);
    $('#exl').innerHTML = (q && !same ? `<div class="list"><button class="item" data-act="exnew"><span class="g"><b>Lisää uusi: ${esc(q)}</b></span></button></div>` : '') +
      (m.length ? `<div class="list">${m.map((x) => `<button class="item" data-act="exadd" data-id="${x.id}"><b>${esc(x.name)}</b></button>`).join('')}</div>` : '');
  }
  dlg.addEventListener('input', (e) => {
    if (e.target.id === 'exq') return drawEx();
    const k = e.target.dataset.e; if (k) ed[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
  });

  function addExercise(id) {
    cur.exercises.push({ exId: id, timed: !!(exOf(id) || {}).timed, sets: [{ reps: null, weight: null, secs: null }] });
    changed(); close(); render(true);
  }

  /* ---------- Toiminnot ---------- */
  async function exportRep(kind, btn) {
    btn.disabled = true;
    try {
      const r = named(Report.build(rep.kind, rep.key, workouts, ctx));
      await Export.share(kind === 'pdf' ? Export.pdf(r) : await Export.excel(r, ctx));
    } catch (e) { console.error(e); toast('Tiedoston luonti epäonnistui.'); } finally { btn.disabled = false; }
  }
  const act = {
    close, go: (d) => { location.hash = d.v; }, hback: () => history.back(),
    back: () => (history.length > 1 ? history.back() : (location.hash = '#/')),
    more: () => { shown += 40; render(true); },
    new: (d) => pickSport(d.date),
    start: async (d) => {
      close(); await leaveForm();
      const w = M.newWorkout(d.id, pend, pend === today() ? now() : '');
      cur = w; workouts.push(w); location.hash = '#/w/' + w.id;
    },
    day: (d) => { calDay = d.v; render(true); },
    step: (d) => {
      const n = Number(d.v);
      if (d.id === 'cal') { calMonth = M.addMonths(calMonth, n); calDay = calMonth === M.monthStart(today()) ? today() : calMonth; return render(true); }
      const k = rep.key; location.replace(`#/raportit/${rep.kind}/${rep.kind === 'day' ? M.addDays(k, n) : rep.kind === 'week' ? M.addDays(k, 7 * n) : M.addMonths(k, n)}`);
    },
    weeks: (d) => { st.weeks = d.v; render(true); },
    rkind: (d) => location.replace(`#/raportit/${d.v}/${rep.key}`),
    pdf: (d, b) => exportRep('pdf', b), xlsx: (d, b) => exportRep('xlsx', b),
    pick: (d, b) => {
      const v = Number(d.v); cur[d.f] = cur[d.f] === v ? null : v; changed();
      b.parentNode.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', Number(x.dataset.v) === cur[d.f]));
    },
    addex: pickEx, exadd: (d) => addExercise(d.id),
    exnew: async () => { const x = M.normalizeExercise({ id: M.uid(), name: $('#exq').value }); if (!x) return; exercises.push(x); await DB.put('exercises', x).catch(fail); addExercise(x.id); },
    delex: (d) => { const x = cur.exercises[d.i]; if (x.sets.some(M.setFilled) && !confirm(`Poistetaanko ${exName(x.exId)} ja sen sarjat?`)) return; cur.exercises.splice(d.i, 1); changed(); render(true); },
    addset: (d) => { const s = cur.exercises[d.i].sets, l = s[s.length - 1]; s.push(l ? { ...l } : { reps: null, weight: null, secs: null }); changed(); render(true); },
    delset: (d) => { cur.exercises[d.i].sets.splice(d.k, 1); changed(); render(true); },
    useprev: (d) => { const x = cur.exercises[d.i], p = M.previousExercise(workouts, cur, x.exId); x.timed = p.ex.timed; x.sets = p.ex.sets.filter(M.setFilled).map((q) => ({ ...q })); changed(); render(true); },
    finish: async () => {
      if (sportOf(cur.sportId).mode === 'rest' && cur.academy && !cur.notes.trim() && !confirm('Syy puuttuu muistiinpanoista. Akatemiaraportti tarvitsee syyn. Tallennetaanko silti?')) return;
      if (cur.draft) { if (!touched(cur) && sportOf(cur.sportId).mode !== 'rest' && !confirm('Harjoituksessa ei ole vielä tietoja. Tallennetaanko se silti?')) return; cur.draft = false; changed(); await flush(); toast('Merkintä tallennettu'); }
      await leaveForm(); location.replace('#/');
    },
    wreport: async () => { await flush(); location.hash = '#/raportit/workout/' + cur.id; },
    delw: async () => {
      if (!confirm('Poistetaanko harjoitus pysyvästi?')) return;
      const w = cur; clearTimeout(saveT); saveT = null; cur = null; workouts = workouts.filter((x) => x !== w);
      await DB.del('workouts', w.id).catch(fail); setMeta('changed', Date.now()); toast('Harjoitus poistettu'); location.replace('#/');
    },
    sport: (d) => sportDlg(d.id),
    smode: (d) => { ed.mode = d.v; drawSport(); }, space: (d) => { ed.pace = d.v; drawSport(); }, scolor: (d) => { ed.color = Number(d.v); drawSport(); },
    ssave: async () => {
      const s = M.normalizeSport(ed); if (!s) return toast('Anna lajille nimi.');
      if (sports.some((x) => x.id !== s.id && x.name.toLocaleLowerCase('fi') === s.name.toLocaleLowerCase('fi'))) return toast('Samanniminen laji on jo olemassa.');
      sports = sports.filter((x) => x.id !== s.id).concat(s); await DB.put('sports', s).catch(fail); setMeta('changed', Date.now());
      if (pend && ed.isNew && !location.hash.startsWith('#/asetukset')) pickSport(pend); else { close(); render(true); }
    },
    exedit: (d) => exDlg(d.id),
    esave: async () => { const x = M.normalizeExercise(ed); if (!x) return toast('Anna liikkeelle nimi.'); exercises = exercises.filter((y) => y.id !== x.id).concat(x); await DB.put('exercises', x).catch(fail); setMeta('changed', Date.now()); close(); render(true); },
    place: (d) => placeDlg(d.id),
    psave: async () => {
      const x = M.normalizePlace(ed); if (!x) return toast('Anna paikalle nimi.');
      if (places.some((p) => p.id !== x.id && p.name.toLocaleLowerCase('fi') === x.name.toLocaleLowerCase('fi'))) return toast('Samanniminen paikka on jo olemassa.');
      places = places.filter((p) => p.id !== x.id).concat(x); await DB.put('places', x).catch(fail); setMeta('changed', Date.now());
      if (cur && ed.isNew) { cur.placeId = x.id; changed(); }
      close(); render(true);
    },
    backup: async () => {
      const t = Date.now(), body = JSON.stringify({ app: 'harjoituspaivakirja', version: 1, created: new Date(t).toISOString(), nick: meta.nick || '', workouts, sports, exercises, places }, null, 1);
      if (await Export.share(new File([body], `harjoituspaivakirja-${today()}.json`, { type: 'application/json' }))) { await setMeta('backup', t); render(true); }
    },
    install: async () => { const e = installer; if (!e) return; installer = null; await e.prompt(); await e.userChoice; refreshHome(); },
    tpl: () => $('#tfile').click(),
    tpldel: async () => { if (!confirm('Poistetaanko raporttipohja tästä puhelimesta?')) return; delete meta.template; await DB.del('meta', 'template').catch(fail); render(true); },
    apdf: async (d, b) => {
      b.disabled = true;
      try { const p = period(); await Export.share(Export.academy(named(Report.academy(workouts, p.from, p.to, ctx)), meta.template, { ...profile(), period: periodText(p) })); }
      catch (e) { console.error(e); toast('Tiedoston luonti epäonnistui.'); } finally { b.disabled = false; }
    },
    restore: () => $('#bfile').click(),
    wipe: async () => {
      if (!confirm('Poistetaanko kaikki harjoitukset, omat lajit, liikkeet ja paikat tästä laitteesta?') || !confirm('Tätä ei voi perua ilman varmuuskopiota. Poistetaanko varmasti?')) return;
      await DB.clear(); await load(); render(); toast('Tiedot poistettu');
    },
    update: () => { flush().then(() => waiting && waiting.postMessage('paivita')); },
  };
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b && act[b.dataset.act]) act[b.dataset.act](b.dataset, b); });
  document.addEventListener('focusout', (e) => { if (e.target.id === 'fname') e.target.value = Report.fileName(e.target.value, e.target.dataset.def); });
  $('#tfile').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { await setMeta('template', M.readTemplate(await f.text())); render(true); toast('Raporttipohja tuotu'); }
    catch (err) { toast(err.message, 6000); } finally { e.target.value = ''; }
  });
  document.addEventListener('change', async (e) => {
    if (e.target.id !== 'bfile' || !e.target.files[0]) return;
    try {
      const r = M.readBackup(await e.target.files[0].text());
      if (!confirm(`Varmuuskopiossa on ${r.workouts.length} harjoitusta. Ne yhdistetään nykyisiin tietoihin. Jos sama harjoitus on molemmissa, uudempi versio jää voimaan.`)) return;
      const mine = new Map(workouts.map((w) => [w.id, w]));
      const add = r.workouts.filter((w) => !mine.has(w.id) || mine.get(w.id).updated < w.updated);
      await DB.putMany({ workouts: add, sports: r.sports, exercises: r.exercises, places: r.places });
      if (r.nick && !meta.nick) await setMeta('nick', r.nick);
      await load(); render(true); toast(`Palautettu ${add.length} harjoitusta${r.skipped ? `, ${r.skipped} virheellistä ohitettu` : ''}`, 5000);
    } catch (err) { console.error(err); toast(err.message || 'Palautus epäonnistui.', 6000); } finally { e.target.value = ''; }
  });

  /* ---------- Reititys ja käynnistys ---------- */
  function render(keep) {
    const [, a = '', b, c] = location.hash.split('/'), y = scrollY;
    if (a === 'w') { view.innerHTML = vForm(b); derive(); } else if (a === 'kalenteri') view.innerHTML = vCal(); else if (a === 'seuranta') view.innerHTML = vStats();
    else if (a === 'raportit') view.innerHTML = vReport(b, c); else if (a === 'asetukset') view.innerHTML = vSettings(); else view.innerHTML = vHome();
    tabs(a === 'w' ? '' : a); scrollTo(0, keep ? y : 0);
  }
  addEventListener('hashchange', async () => { close(); if (cur && location.hash !== '#/w/' + cur.id) await leaveForm(); render(); });

  async function load() {
    let m;
    [workouts, sports, exercises, m, places] = await Promise.all(['workouts', 'sports', 'exercises', 'meta', 'places'].map(DB.all));
    meta = Object.fromEntries(m.map((x) => [x.id, x.value]));
    if (!places.length) { places = M.DEFAULT_PLACES.map((x) => ({ ...x })); await DB.putMany({ places }); }
    if (!sports.length) { sports = M.DEFAULT_SPORTS.map((x) => ({ ...x })); exercises = M.DEFAULT_EXERCISES.map((x) => ({ ...x })); await DB.putMany({ sports, exercises, meta: [{ id: 'sportsVersion', value: M.SPORTS_VERSION }] }); }
    else if ((meta.sportsVersion || 1) < M.SPORTS_VERSION) { sports = M.migrateSports(sports, meta.sportsVersion || 1); await DB.putMany({ sports, meta: [{ id: 'sportsVersion', value: M.SPORTS_VERSION }] }); }
  }
  let waiting = null;
  function offerUpdate(w) { waiting = w; if ($('#upd')) return; const d = document.createElement('div'); d.id = 'upd'; d.className = 'notice'; d.innerHTML = '<b>Uusi versio on valmis</b><p><button class="btn pri" data-act="update">Päivitä nyt</button></p>'; view.before(d); }
  async function worker() {
    if (!('serviceWorker' in navigator) || !location.protocol.startsWith('http')) return;
    const had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) location.reload(); });
    const r = await navigator.serviceWorker.register('sw.js');
    if (r.waiting && had) offerUpdate(r.waiting);
    r.addEventListener('updatefound', () => { const w = r.installing; w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offerUpdate(w); }); });
  }
  (async () => {
    try {
      await load();
      if (window.seedDemo && !workouts.length) { await DB.put('workouts', window.seedDemo()); await load(); }
      loaded = true; render();
    } catch (e) { console.error(e); view.innerHTML = '<h1>Tietoja ei voitu avata</h1><p>Sulje sovellus ja avaa se uudelleen. Yksityisessä selaustilassa tallennus ei toimi.</p>'; return; }
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    worker().catch(console.error);
  })();
})();
