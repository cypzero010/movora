/* PDF, Excel ja tiedoston jakaminen. Kaikki tehdään laitteessa. */
(function () {
  'use strict';
  /* PDF:n perusfontti kattaa länsieurooppalaiset merkit; muut (esim. emojit) jätetään pois. */
  const clean = (t) => String(t).normalize('NFC').replace(/\u00a0/g, ' ').replace(/[^\n\x20-\x7e\u00a1-\u00ff\u2013\u2014\u2018-\u201e\u2022\u2026\u20acŠšŽžŒœŸ]/gu, '');

  function pdf(rep) {
    const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' });
    const L = 16, W = 210 - 2 * L, BOTTOM = 279;
    let y = 22;
    const need = (h) => { if (y + h > BOTTOM) { doc.addPage(); y = 20; } };
    const heading = (t) => {
      need(26); y += 3;
      doc.setFont('helvetica', 'bold').setFontSize(12).setTextColor(25);
      doc.text(clean(t), L, y, { maxWidth: W }); y += 3;
    };
    const table = (o) => {
      doc.autoTable({ startY: y, margin: { left: L, right: L, top: 18, bottom: 18 }, rowPageBreak: 'avoid',
        styles: { font: 'helvetica', fontSize: 9.5, cellPadding: 1.8, textColor: 35, overflow: 'linebreak' }, ...o });
      y = doc.lastAutoTable.finalY + 6;
    };
    doc.setProperties({ title: clean(`${rep.title} – ${rep.subtitle}`) });
    doc.setFont('helvetica', 'bold').setFontSize(19).setTextColor(25);
    doc.text(clean(rep.title), L, y, { maxWidth: W }); y += 7;
    doc.setFont('helvetica', 'normal').setFontSize(11).setTextColor(95);
    doc.text(clean(rep.subtitle), L, y); y += 4;
    const nick = clean(rep.nick).trim();
    if (nick) { doc.text(`Nimimerkki: ${nick}`, L, y + 1.5); y += 5.5; }
    doc.setDrawColor(27, 100, 190).setLineWidth(0.6).line(L, y, L + W, y); y += 6;

    if (!rep.sections.length) { doc.setFontSize(11).text('Ei harjoituksia tällä jaksolla.', L, y + 4); }
    for (const s of rep.sections) {
      if (s.title) heading(s.title);
      if (s.type === 'kv' && s.rows.length) {
        table({ body: s.rows.map((r) => r.map(clean)), theme: 'plain', columnStyles: { 0: { cellWidth: 52, textColor: 95 }, 1: { fontStyle: 'bold' } },
          styles: { font: 'helvetica', fontSize: 10, cellPadding: { top: 1, bottom: 1, left: 0, right: 2 }, textColor: 35 } });
      } else if (s.type === 'table') {
        const columnStyles = Object.fromEntries(s.num.map((i) => [i, { halign: 'right' }]));
        if (s.wide) Object.assign(columnStyles, { 0: { cellWidth: 26 }, 1: { cellWidth: 30 }, 2: { cellWidth: 25, halign: 'right' }, 3: { cellWidth: 17, halign: 'right' } });
        table({ head: [s.head.map((h, i) => ({ content: clean(h), styles: { halign: s.num.includes(i) ? 'right' : 'left' } }))],
          body: s.rows.map((r) => r.map(clean)), theme: 'striped', columnStyles,
          headStyles: { fillColor: [230, 238, 248], textColor: 25, fontStyle: 'bold' }, alternateRowStyles: { fillColor: [248, 249, 251] } });
      } else if (s.type === 'text') {
        table({ body: [[clean(s.text)]], theme: 'plain', rowPageBreak: 'auto', styles: { font: 'helvetica', fontSize: 10, cellPadding: { top: 1, bottom: 1, left: 0, right: 0 }, textColor: 35, overflow: 'linebreak' } });
      } else y += 4;
    }
    const n = doc.getNumberOfPages();
    for (let i = 1; i <= n; i++) {
      doc.setPage(i).setFont('helvetica', 'normal').setFontSize(8.5).setTextColor(120);
      doc.text(`Harjoituspäiväkirja · tulostettu ${Model.fmtDate(Model.toISO(new Date()))}`, L, 288);
      doc.text(`${i} / ${n}`, L + W, 288, { align: 'right' });
    }
    return new File([doc.output('blob')], rep.file + '.pdf', { type: 'application/pdf' });
  }

  /* Akatemiaraportti pohjan mukaan. info: {name, sport, school, period} */
  function academy(rep, tpl, info) {
    const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' });
    const L = 19, TL = 17, R = 190, BOTTOM = 208, ROW = 6;
    const font = (size, style) => doc.setFont('helvetica', style || 'normal').setFontSize(size);
    doc.setTextColor(0).setDrawColor(0).setLineWidth(0.2);
    doc.setProperties({ title: clean(tpl.title) });
    if (tpl.logo) {
      const k = Math.min(55 / tpl.logo.width, 18 / tpl.logo.height), w = tpl.logo.width * k;
      doc.addImage(tpl.logo.data, R - w, 10, w, tpl.logo.height * k);
    }
    font(12.5, 'bold').text(clean(tpl.org), L, 22);
    font(10.5); tpl.contact.forEach((t, i) => doc.text(clean(t), L, 32 + i * 5.2));
    font(12).text(clean(tpl.title), L, 62, { maxWidth: R - L });
    /* Kentän arvo viivan päällä; pitkä teksti pienennetään mahtumaan. */
    const field = (label, value, x, y, end) => {
      font(10.5).text(label, x, y);
      const x0 = x + doc.getTextWidth(label) + 1.5; let v = clean(value || '').trim(), size = 10.5;
      doc.line(x0, y + 1, end, y + 1);
      while (doc.getTextWidth(v) > end - x0 - 1 && size > 7) font(size -= 0.5);
      while (v && doc.getTextWidth(v) > end - x0 - 1) v = v.slice(0, -1);
      if (v) doc.text(v, x0 + 0.5, y);
    };
    field('Nimi:', info.name, L, 72.5, 98); field('Laji:', info.sport, 102, 72.5, R);
    field('Oppilaitos:', info.school, L, 81.5, 98); field('Jakso:', info.period, 102, 81.5, R);

    const opts = { theme: 'grid', margin: { left: TL, right: 210 - R, top: 24, bottom: 297 - BOTTOM - 0.5 }, rowPageBreak: 'avoid',
      styles: { font: 'helvetica', fontSize: 9, cellPadding: { top: 1.1, bottom: 1.1, left: 1.8, right: 1.8 }, textColor: 0, lineColor: 0, lineWidth: 0.2, minCellHeight: ROW, overflow: 'linebreak' },
      headStyles: { fillColor: false, textColor: 0, fontStyle: 'normal', lineWidth: 0.2, lineColor: 0 }, columnStyles: { 0: { cellWidth: 29.5 }, 1: { cellWidth: 67.5 }, 2: { cellWidth: R - TL - 97 } } };
    const body = rep.rows.map((r) => [r.date, clean(r.place), clean(r.text)]);
    doc.autoTable({ ...opts, startY: 87.5, head: [tpl.columns.map(clean)], body: body.length ? body : [['', '', '']] });
    let y = doc.lastAutoTable.finalY;
    if (doc.getNumberOfPages() === 1) {
      /* Tyhjät rivit piirretään viivoina, jotta ne eivät voi koskaan siirtyä uudelle sivulle. */
      doc.setDrawColor(0).setLineWidth(0.2);
      for (; y + ROW <= BOTTOM; y += ROW) [[TL, 29.5], [TL + 29.5, 67.5], [TL + 97, R - TL - 97]].forEach(([x, w]) => doc.rect(x, y, w, ROW));
    }
    /* Ohjeet ja allekirjoitukset pidetään yhdessä. */
    font(9);
    const ins = tpl.instructions.map((t) => doc.splitTextToSize(clean(t), R - L - 13));
    const height = 11 + 7 + ins.reduce((a, l) => a + l.length * 4.1 + 0.4, 0) + 28;
    if (y + height > 291) { doc.addPage(); y = 14; }
    y += 11;
    if (tpl.instructionsTitle) { doc.text(clean(tpl.instructionsTitle), L, y); y += 7; }
    for (const l of ins) { doc.text('-', L + 6.5, y); doc.text(l, L + 12.5, y, { lineHeightFactor: 1.29 }); y += l.length * 4.1 + 0.4; }
    y += 10;
    const sign = (x, w, yy, label) => { if (!label) return; doc.line(x, yy, x + w, yy); font(7.5).text(clean(label), x, yy + 3.6); };
    sign(L, 58, y, tpl.signatures.athlete); sign(111, 67, y, tpl.signatures.coach); sign(111, 67, y + 12, tpl.signatures.name);

    const n = doc.getNumberOfPages();
    for (let i = 1; n > 1 && i <= n; i++) {
      doc.setPage(i); font(8);
      if (i > 1) doc.text(clean([tpl.title, info.name, info.period].filter(Boolean).join(' · ')), L, 12, { maxWidth: R - L });
      doc.text(`${i} / ${n}`, R, 292, { align: 'right' });
    }
    return new File([doc.output('blob')], rep.file + '.pdf', { type: 'application/pdf' });
  }

  async function excel(rep, ctx) {
    const blob = await window.writeXlsxFile(Report.sheets(rep, ctx)).toBlob();
    return new File([blob], rep.file + '.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  /* Puhelimessa jakovalikko, tietokoneella tavallinen lataus. Palauttaa false, jos käyttäjä perui. */
  async function share(file) {
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file); a.download = file.name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    return true;
  }
  window.Export = { pdf, academy, excel, share };
})();
