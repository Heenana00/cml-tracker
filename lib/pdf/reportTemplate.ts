export interface PdfReportReading {
  readingDateIso: string;
  thickness: number;
  inspectorName: string | null;
  notes: string | null;
}

export interface PdfReportData {
  organizationName: string;
  facilityName: string;
  equipmentTag: string;
  cmlLabel: string;
  nominalThickness: number;
  minimumRequiredThickness: number;
  inspectionCode: string;
  status: string;
  corrosionRate: number | null;
  corrosionMethod: "LT" | "ST" | "MAX" | null;
  remainingLifeYears: number | null;
  lifeStatus: "OK" | "NO_ACTIVE_CORROSION" | "INSUFFICIENT_DATA";
  isOverdue: boolean;
  dueDateIso: string | null;
  /** Most-recent-first. */
  readings: PdfReportReading[];
  generatedAtIso: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatRemainingLife(data: PdfReportData): string {
  if (data.lifeStatus === "INSUFFICIENT_DATA") return "Insufficient data to calculate";
  if (data.lifeStatus === "NO_ACTIVE_CORROSION") {
    return "No active corrosion detected (thickness stable or increasing)";
  }
  if (data.remainingLifeYears === null) return "—";
  if (data.remainingLifeYears < 0) {
    return `URGENT: already ${Math.abs(data.remainingLifeYears).toFixed(2)} years past minimum required thickness`;
  }
  return `${data.remainingLifeYears.toFixed(2)} years`;
}

function formatCorrosionRate(data: PdfReportData): string {
  if (data.corrosionRate === null || data.corrosionMethod === null) {
    return "Insufficient data to calculate";
  }
  return `${data.corrosionRate.toFixed(4)} mm/year (${data.corrosionMethod}-CR governed)`;
}

function formatDueDate(data: PdfReportData): string {
  if (data.isOverdue) {
    return `OVERDUE${data.dueDateIso ? ` (${data.dueDateIso})` : ""}`;
  }
  return data.dueDateIso ?? "Cannot calculate (insufficient data)";
}

function formatGeneratedAt(iso: string): string {
  const date = new Date(iso);
  return `${date.toISOString().slice(0, 10)} ${date.toISOString().slice(11, 16)} UTC`;
}

export function renderCmlReportHtml(data: PdfReportData): string {
  const remainingLifeText = formatRemainingLife(data);
  const isRemainingLifeUrgent = data.lifeStatus === "OK" && (data.remainingLifeYears ?? 0) < 0;

  const readingsRows =
    data.readings.length === 0
      ? `<tr><td colspan="4" class="empty">No readings recorded.</td></tr>`
      : data.readings
          .map(
            (reading) => `
        <tr>
          <td>${escapeHtml(reading.readingDateIso)}</td>
          <td>${reading.thickness.toFixed(3)} mm</td>
          <td>${escapeHtml(reading.inspectorName ?? "—")}</td>
          <td>${escapeHtml(reading.notes ?? "—")}</td>
        </tr>`,
          )
          .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>CML Report — ${escapeHtml(data.cmlLabel)}</title>
<style>
  * { box-sizing: border-box; }
  body {
    font-family: Arial, Helvetica, sans-serif;
    color: #171717;
    margin: 0;
    padding: 0;
    font-size: 12px;
  }
  .header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    border-bottom: 3px solid #171717;
    padding-bottom: 12px;
    margin-bottom: 20px;
  }
  .header h1 {
    font-size: 20px;
    margin: 0 0 4px 0;
  }
  .header .subtitle {
    color: #4b5563;
    font-size: 13px;
  }
  .header .generated {
    text-align: right;
    color: #4b5563;
    font-size: 11px;
    white-space: nowrap;
  }
  h2 {
    font-size: 14px;
    margin: 0 0 8px 0;
    padding-bottom: 4px;
    border-bottom: 1px solid #e5e7eb;
  }
  section {
    margin-bottom: 20px;
  }
  dl.fields {
    display: grid;
    grid-template-columns: max-content 1fr;
    column-gap: 16px;
    row-gap: 6px;
    margin: 0;
  }
  dl.fields dt {
    color: #4b5563;
    font-weight: bold;
  }
  dl.fields dd {
    margin: 0;
  }
  .urgent {
    color: #b91c1c;
    font-weight: bold;
  }
  .overdue-banner {
    background: #fef2f2;
    border: 1px solid #dc2626;
    color: #b91c1c;
    font-weight: bold;
    padding: 8px 12px;
    border-radius: 4px;
    margin-bottom: 16px;
  }
  .disclaimer {
    background: #f3f4f6;
    border: 1px solid #9ca3af;
    border-radius: 4px;
    padding: 10px 12px;
    font-size: 11px;
    font-style: italic;
    color: #1f2937;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 11px;
  }
  table th, table td {
    border: 1px solid #d1d5db;
    padding: 6px 8px;
    text-align: left;
  }
  table th {
    background: #f3f4f6;
  }
  table td.empty {
    text-align: center;
    color: #6b7280;
  }
  .footer {
    margin-top: 24px;
    padding-top: 8px;
    border-top: 1px solid #e5e7eb;
    color: #9ca3af;
    font-size: 10px;
  }
</style>
</head>
<body>
  <div class="header">
    <div>
      <h1>Condition Monitoring Location Report</h1>
      <div class="subtitle">
        ${escapeHtml(data.organizationName)} &middot; ${escapeHtml(data.facilityName)} &middot;
        Equipment ${escapeHtml(data.equipmentTag)} &middot; CML ${escapeHtml(data.cmlLabel)}
      </div>
    </div>
    <div class="generated">
      Report generated<br />
      ${escapeHtml(formatGeneratedAt(data.generatedAtIso))}
    </div>
  </div>

  ${
    data.isOverdue
      ? `<div class="overdue-banner">OVERDUE — this CML requires immediate inspection.</div>`
      : ""
  }

  <section>
    <h2>CML Details</h2>
    <dl class="fields">
      <dt>Nominal Thickness</dt>
      <dd>${data.nominalThickness.toFixed(3)} mm</dd>
      <dt>Minimum Required Thickness</dt>
      <dd>${data.minimumRequiredThickness.toFixed(3)} mm</dd>
      <dt>Inspection Code</dt>
      <dd>${escapeHtml(data.inspectionCode)}</dd>
      <dt>Status</dt>
      <dd>${escapeHtml(data.status)}</dd>
    </dl>
  </section>

  <section>
    <h2>Calculated Condition</h2>
    <dl class="fields">
      <dt>Corrosion Rate</dt>
      <dd>${escapeHtml(formatCorrosionRate(data))}</dd>
      <dt>Remaining Life</dt>
      <dd class="${isRemainingLifeUrgent ? "urgent" : ""}">${escapeHtml(remainingLifeText)}</dd>
      <dt>Next Inspection Due</dt>
      <dd class="${data.isOverdue ? "urgent" : ""}">${escapeHtml(formatDueDate(data))}</dd>
    </dl>
    <p class="disclaimer">
      Calculated estimate — does not replace review by a qualified inspector per applicable code.
    </p>
  </section>

  <section>
    <h2>Reading History</h2>
    <table>
      <thead>
        <tr>
          <th>Date</th>
          <th>Thickness</th>
          <th>Inspector</th>
          <th>Notes</th>
        </tr>
      </thead>
      <tbody>
        ${readingsRows}
      </tbody>
    </table>
  </section>

  <div class="footer">CML Tracker — automatically generated report</div>
</body>
</html>`;
}
