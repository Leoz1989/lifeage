const { Resend } = require('resend');

const resend = new Resend(process.env.RESEND_API_KEY);

async function sendReport({ to, pdfBuffer, results, userInput }) {
  const { chronoAge, relativeAge, ageDiff } = results;
  const diffText = ageDiff > 0
    ? `Your relative age is <strong>${ageDiff} years higher</strong> than your calendar age — you have used more of your statistical lifespan than someone who always lived in a high life-expectancy country.`
    : ageDiff < 0
    ? `Your relative age is <strong>${Math.abs(ageDiff)} years lower</strong> than your calendar age — you have used less of your lifespan than average.`
    : 'Your relative age matches your calendar age.';

  const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f7f5f0;font-family:sans-serif;">
  <div style="max-width:580px;margin:32px auto;background:#fff;border-radius:12px;overflow:hidden;border:1px solid #d8d2c6;">
    <div style="background:#2d6a4f;padding:28px 32px;">
      <h1 style="margin:0;color:#fff;font-size:22px;font-weight:700;">LifeAge</h1>
      <p style="margin:6px 0 0;color:#a8d8b9;font-size:13px;">Your Relative Age Report</p>
    </div>
    <div style="padding:28px 32px;">
      <p style="color:#1a1714;font-size:15px;line-height:1.6;">
        Your report is attached as a PDF. Here's a quick summary:
      </p>
      <div style="display:flex;gap:12px;margin:20px 0;flex-wrap:wrap;">
        <div style="flex:1;min-width:120px;background:#f0ede6;border-radius:8px;padding:14px 16px;border:1px solid #d8d2c6;">
          <div style="font-size:11px;color:#5a5550;text-transform:uppercase;letter-spacing:.05em;font-weight:600;">Chronological age</div>
          <div style="font-size:28px;font-weight:700;color:#1a1714;margin-top:4px;">${chronoAge}</div>
        </div>
        <div style="flex:1;min-width:120px;background:#d8f3dc;border-radius:8px;padding:14px 16px;border:1px solid #2d6a4f;">
          <div style="font-size:11px;color:#2d6a4f;text-transform:uppercase;letter-spacing:.05em;font-weight:600;">Relative age</div>
          <div style="font-size:28px;font-weight:700;color:#2d6a4f;margin-top:4px;">${relativeAge}</div>
        </div>
      </div>
      <p style="color:#5a5550;font-size:13px;line-height:1.6;">${diffText}</p>
      <p style="color:#5a5550;font-size:13px;line-height:1.6;">
        Your full breakdown by country, compensation factors, and methodology are in the attached PDF.
      </p>
      <div style="margin-top:24px;padding-top:20px;border-top:1px solid #d8d2c6;">
        <p style="color:#9a9590;font-size:11px;line-height:1.5;margin:0;">
          Life expectancy data approximated from WHO and World Bank historical records.
          This report is for informational purposes only.<br><br>
          You received this because you requested a report at LifeAge.
        </p>
      </div>
    </div>
  </div>
</body>
</html>`;

  const result = await resend.emails.send({
    from: `${process.env.EMAIL_FROM_NAME} <${process.env.EMAIL_FROM}>`,
    to,
    subject: `Your LifeAge Report — Relative Age: ${relativeAge}`,
    html,
    attachments: [{
      filename: 'lifeage-report.pdf',
      content: pdfBuffer.toString('base64'),
    }],
  });

  return result;
}

module.exports = { sendReport };
