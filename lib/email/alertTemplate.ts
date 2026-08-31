export interface AlertCmlItem {
  cmlId: string;
  facilityName: string;
  equipmentTag: string;
  cmlLabel: string;
  isOverdue: boolean;
  remainingLifeYears: number | null;
  dueDateIso: string | null;
}

export interface AlertEmailData {
  organizationName: string;
  items: AlertCmlItem[];
  appUrl: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function renderAlertEmailSubject(itemCount: number): string {
  return `[CML Tracker] ${itemCount} item${itemCount === 1 ? "" : "s"} need${itemCount === 1 ? "s" : ""} attention`;
}

function formatStatus(item: AlertCmlItem): string {
  if (item.isOverdue) return "OVERDUE";
  if (item.remainingLifeYears === null) return "—";
  return `${item.remainingLifeYears.toFixed(2)} years remaining`;
}

function formatRemainingLife(item: AlertCmlItem): string {
  if (item.remainingLifeYears === null) return "—";
  return `${item.remainingLifeYears.toFixed(2)} years`;
}

/**
 * Plain, table-based HTML with inline styles only — deliberately no
 * external stylesheet, flexbox, or grid, since email clients render a
 * disjoint, unpredictable subset of CSS.
 */
export function renderAlertEmailHtml(data: AlertEmailData): string {
  const rows = data.items
    .map((item) => {
      const detailUrl = `${data.appUrl}/cmls/${item.cmlId}`;
      const statusStyle = item.isOverdue
        ? "padding:8px;border:1px solid #d1d5db;color:#b91c1c;font-weight:bold;"
        : "padding:8px;border:1px solid #d1d5db;";

      return `
        <tr>
          <td style="padding:8px;border:1px solid #d1d5db;">${escapeHtml(item.facilityName)}</td>
          <td style="padding:8px;border:1px solid #d1d5db;">${escapeHtml(item.equipmentTag)}</td>
          <td style="padding:8px;border:1px solid #d1d5db;">
            <a href="${escapeHtml(detailUrl)}">${escapeHtml(item.cmlLabel)}</a>
          </td>
          <td style="${statusStyle}">${escapeHtml(formatStatus(item))}</td>
          <td style="padding:8px;border:1px solid #d1d5db;">${escapeHtml(formatRemainingLife(item))}</td>
          <td style="padding:8px;border:1px solid #d1d5db;">${escapeHtml(item.dueDateIso ?? "—")}</td>
        </tr>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
  <body style="margin:0;padding:16px;font-family:Arial,Helvetica,sans-serif;color:#171717;">
    <h2 style="margin:0 0 8px 0;font-size:18px;">
      ${escapeHtml(data.organizationName)}: ${data.items.length} CML${data.items.length === 1 ? "" : "s"} need attention
    </h2>
    <p style="margin:0 0 16px 0;color:#4b5563;font-size:14px;">
      The following condition monitoring locations are overdue for inspection, or due within the
      next 30 days.
    </p>
    <p style="margin:0 0 16px 0;font-size:12px;color:#6b7280;font-style:italic;">
      Calculated estimate — does not replace review by a qualified inspector per applicable code.
    </p>
    <table style="border-collapse:collapse;width:100%;font-size:13px;">
      <thead>
        <tr style="background:#f3f4f6;">
          <th style="padding:8px;border:1px solid #d1d5db;text-align:left;">Facility</th>
          <th style="padding:8px;border:1px solid #d1d5db;text-align:left;">Equipment</th>
          <th style="padding:8px;border:1px solid #d1d5db;text-align:left;">CML</th>
          <th style="padding:8px;border:1px solid #d1d5db;text-align:left;">Status</th>
          <th style="padding:8px;border:1px solid #d1d5db;text-align:left;">Remaining Life</th>
          <th style="padding:8px;border:1px solid #d1d5db;text-align:left;">Next Due</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  </body>
</html>`;
}
