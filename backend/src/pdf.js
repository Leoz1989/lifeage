const PDFDocument = require('pdfkit');

function generateReport(results, userInput) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50, size: 'A4' });
    const chunks = [];
    doc.on('data', chunk => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const { chronoAge, relativeAge, ageDiff, effectiveLE, referenceLE, details } = results;
    const { birthYear, gender, currentYear } = userInput;
    const genderLabel = gender === 'M' ? 'Male' : 'Female';
    const diffLabel = ageDiff > 0 ? `${ageDiff} years older` : ageDiff < 0 ? `${Math.abs(ageDiff)} years younger` : 'same';
    const dateStr = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

    // ── Header ──
    doc.rect(0, 0, doc.page.width, 90).fill('#2d6a4f');
    doc.fillColor('white')
       .fontSize(26).font('Helvetica-Bold')
       .text('LifeAge', 50, 28);
    doc.fontSize(11).font('Helvetica')
       .text('Your Relative Age Report', 50, 58);
    doc.fillColor('#a8d8b9').fontSize(9)
       .text(dateStr, doc.page.width - 150, 62, { width: 100, align: 'right' });

    // ── Personal info ──
    doc.fillColor('#1a1714').moveDown(2);
    doc.y = 110;
    doc.fontSize(10).font('Helvetica').fillColor('#5a5550')
       .text(`Born: ${birthYear}  ·  Sex: ${genderLabel}  ·  Current year: ${currentYear}`, 50);

    // ── Key numbers ──
    doc.moveDown(1.2);
    const tileY = doc.y;
    const tileW = 115;
    const tileH = 72;
    const tiles = [
      { label: 'Chronological Age', value: `${chronoAge}`, sub: 'years since birth', color: '#f0ede6', border: '#d8d2c6' },
      { label: 'Relative Age',      value: `${relativeAge}`, sub: 'life-expectancy adjusted', color: '#d8f3dc', border: '#2d6a4f' },
      { label: 'Difference',        value: `${ageDiff > 0 ? '+' : ''}${ageDiff}`, sub: diffLabel, color: ageDiff > 1 ? '#fce8e0' : '#d8f3dc', border: ageDiff > 1 ? '#b5451b' : '#2d6a4f' },
      { label: 'Effective LE',      value: `${effectiveLE}`, sub: 'your weighted avg', color: '#f0ede6', border: '#d8d2c6' },
    ];

    tiles.forEach((tile, i) => {
      const x = 50 + i * (tileW + 10);
      doc.rect(x, tileY, tileW, tileH).fillAndStroke(tile.color, tile.border);
      doc.fillColor('#5a5550').fontSize(7.5).font('Helvetica-Bold')
         .text(tile.label.toUpperCase(), x + 8, tileY + 10, { width: tileW - 16 });
      doc.fillColor('#1a1714').fontSize(22).font('Helvetica-Bold')
         .text(tile.value, x + 8, tileY + 24, { width: tileW - 16 });
      doc.fillColor('#5a5550').fontSize(7.5).font('Helvetica')
         .text(tile.sub, x + 8, tileY + 52, { width: tileW - 16 });
    });

    // ── Explanation ──
    doc.y = tileY + tileH + 20;
    doc.fontSize(9).font('Helvetica').fillColor('#5a5550')
       .text(
         `Your relative age reflects how much of your statistical lifespan you have used, expressed as the equivalent age in the highest life-expectancy country in your profile (reference LE: ${referenceLE} years). ` +
         (ageDiff > 0
           ? `Because you lived in countries with below-reference life expectancy, you have consumed more of your lifespan than your calendar age suggests — the equivalent of being ${ageDiff} years older than a person who always lived in the reference country.`
           : ageDiff < 0
           ? `Because you lived in countries with above-reference life expectancy, you have consumed less of your lifespan — the equivalent of being ${Math.abs(ageDiff)} years younger.`
           : `Your relative age matches your chronological age.`),
         50, doc.y, { width: doc.page.width - 100 }
       );

    // ── Country breakdown table ──
    doc.moveDown(1.5);
    doc.fontSize(13).font('Helvetica-Bold').fillColor('#1a1714')
       .text('Country Breakdown', 50);
    doc.moveDown(0.4);

    // Table header
    const colX = [50, 180, 290, 370, 450];
    const headers = ['Country', 'Period', 'Years lived', 'Avg LE at birth', 'Relative years'];
    doc.rect(50, doc.y, doc.page.width - 100, 20).fill('#2d6a4f');
    headers.forEach((h, i) => {
      doc.fillColor('white').fontSize(8).font('Helvetica-Bold')
         .text(h, colX[i] + 4, doc.y - 16, { width: (colX[i + 1] || colX[i] + 100) - colX[i] - 4 });
    });
    doc.y += 4;

    // Table rows
    details.forEach((d, idx) => {
      const rowY = doc.y;
      if (idx % 2 === 0) doc.rect(50, rowY, doc.page.width - 100, 18).fill('#f7f5f0');
      const row = [d.name, `${d.from}–${d.to}`, `${d.years}`, `${Math.round(d.le)} yrs`, `${d.relYears}`];
      row.forEach((val, i) => {
        doc.fillColor('#1a1714').fontSize(8.5).font('Helvetica')
           .text(val, colX[i] + 4, rowY + 4, { width: (colX[i + 1] || colX[i] + 100) - colX[i] - 4 });
      });
      doc.y = rowY + 18;
    });

    // ── Compensation section ──
    const compPeriods = details.filter(d => referenceLE - d.le > 0.5);
    if (compPeriods.length > 0) {
      doc.moveDown(1.5);
      doc.fontSize(13).font('Helvetica-Bold').fillColor('#1a1714')
         .text('Compensation Adjustment');
      doc.moveDown(0.4);
      doc.fontSize(9).font('Helvetica').fillColor('#5a5550')
         .text(
           'If you worked in a country with lower life expectancy than your reference country, each calendar year consumed a larger share of your lifespan. The factor below shows how much additional compensation would equalize one worked year in life-fraction terms.',
           50, doc.y, { width: doc.page.width - 100 }
         );
      doc.moveDown(0.8);

      compPeriods.forEach(d => {
        const factor = referenceLE / d.le;
        const pctMore = Math.round((factor - 1) * 100);
        doc.rect(50, doc.y, doc.page.width - 100, 36).fillAndStroke('#fce8e0', '#b5451b');
        doc.fillColor('#1a1714').fontSize(10).font('Helvetica-Bold')
           .text(`${d.name} (${d.from}–${d.to})`, 60, doc.y - 28);
        doc.fillColor('#b5451b').fontSize(14).font('Helvetica-Bold')
           .text(`${factor.toFixed(2)}×`, 60, doc.y - 16);
        doc.fillColor('#5a5550').fontSize(8.5).font('Helvetica')
           .text(`LE ${Math.round(d.le)} vs ${Math.round(referenceLE)} yrs — each year worked = ${pctMore}% more lifespan used`, 100, doc.y - 16);
        doc.y += 10;
      });
    }

    // ── Footer ──
    doc.fontSize(7.5).fillColor('#9a9590').font('Helvetica')
       .text(
         'Life expectancy data approximated from WHO and World Bank historical records. This report is for informational purposes only.',
         50, doc.page.height - 40, { width: doc.page.width - 100, align: 'center' }
       );

    doc.end();
  });
}

module.exports = { generateReport };
