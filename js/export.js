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
  window.Export = { pdf, excel, share };
})();
