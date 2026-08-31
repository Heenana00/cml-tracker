/**
 * Shared, framework-agnostic validation for CSV-imported Readings. Used both
 * client-side (raw CSV strings, after column mapping) and server-side
 * (defense-in-depth re-validation of the already-normalized payload).
 */

export interface RawReadingRow {
  readingDate: string;
  thickness: string;
  inspectorName: string;
  notes: string;
}

export interface NormalizedReadingRow {
  readingDate: string; // ISO yyyy-mm-dd
  thickness: number;
  inspectorName: string | null;
  notes: string | null;
}

export interface RowValidationError {
  rowNumber: number; // 1-based, matches CSV data-row order (excluding header)
  errors: string[];
}

export interface ValidateReadingRowsResult {
  validRows: Array<{ rowNumber: number; row: NormalizedReadingRow }>;
  invalidRows: RowValidationError[];
}

/**
 * Duplicate identity is (readingDate, thickness) only — inspectorName and
 * notes are metadata, not part of what makes two readings "the same
 * measurement."
 */
export interface ExistingReadingKey {
  readingDate: string; // ISO yyyy-mm-dd
  thickness: number;
}

/**
 * Exported so both the client-side validator (against readings already
 * loaded for display) and the server route (against a fresh DB query) use
 * the exact same duplicate-identity rule: (readingDate, thickness) only.
 */
export function makeDuplicateKey(readingDate: string, thickness: number): string {
  return `${readingDate}::${thickness}`;
}

type SlashDateFormat = "DMY" | "MDY" | "AMBIGUOUS";

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const SLASH_DATE_PATTERN = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;

/**
 * Infers whether a column of slash-separated dates is DD/MM/YYYY or
 * MM/DD/YYYY by looking for a value in either position that exceeds 12
 * (which can only be a day, never a month) anywhere in the column. A real
 * export uses one consistent format throughout, so evidence from any row
 * disambiguates the whole column. If evidence points both ways (a malformed
 * or mixed file) or no row disambiguates at all, the format is genuinely
 * ambiguous and must not be guessed.
 */
function inferSlashDateFormat(rawDates: string[]): SlashDateFormat {
  let evidenceForDMY = false;
  let evidenceForMDY = false;

  for (const raw of rawDates) {
    const match = SLASH_DATE_PATTERN.exec(raw.trim());
    if (!match) continue;

    const first = Number(match[1]);
    const second = Number(match[2]);

    if (first > 12) evidenceForDMY = true;
    if (second > 12) evidenceForMDY = true;
  }

  if (evidenceForDMY && evidenceForMDY) return "AMBIGUOUS";
  if (evidenceForDMY) return "DMY";
  if (evidenceForMDY) return "MDY";
  return "AMBIGUOUS";
}

function parseReadingDate(
  raw: string,
  slashFormat: SlashDateFormat,
): { isoDate: string | null; error: string | null } {
  const trimmed = raw.trim();

  if (!trimmed) {
    return { isoDate: null, error: "Missing date." };
  }

  const isoMatch = ISO_DATE_PATTERN.exec(trimmed);
  if (isoMatch) {
    const date = new Date(`${trimmed}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime())) {
      return { isoDate: null, error: "Invalid date." };
    }
    return { isoDate: trimmed, error: null };
  }

  const slashMatch = SLASH_DATE_PATTERN.exec(trimmed);
  if (slashMatch) {
    if (slashFormat === "AMBIGUOUS") {
      return {
        isoDate: null,
        error:
          "Ambiguous date format (could be DD/MM/YYYY or MM/DD/YYYY) — use YYYY-MM-DD instead.",
      };
    }

    const [, a, b, yearStr] = slashMatch;
    const day = slashFormat === "DMY" ? Number(a) : Number(b);
    const month = slashFormat === "DMY" ? Number(b) : Number(a);
    const year = Number(yearStr);

    if (month < 1 || month > 12 || day < 1 || day > 31) {
      return { isoDate: null, error: "Invalid date." };
    }

    const date = new Date(Date.UTC(year, month - 1, day));
    // Guards impossible dates like 31/02 that the range check alone misses.
    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) {
      return { isoDate: null, error: "Invalid date." };
    }

    const isoDate = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    return { isoDate, error: null };
  }

  return { isoDate: null, error: "Unrecognized date format — use YYYY-MM-DD." };
}

export function isFutureIsoDate(isoDate: string, now: Date = new Date()): boolean {
  return new Date(`${isoDate}T00:00:00.000Z`).getTime() > now.getTime();
}

export function validateThickness(raw: string): { thickness: number | null; error: string | null } {
  const trimmed = raw.trim();

  if (!trimmed) {
    return { thickness: null, error: "Missing thickness." };
  }

  const value = Number(trimmed);

  if (!Number.isFinite(value)) {
    return { thickness: null, error: "Thickness is not a number." };
  }

  if (value <= 0) {
    return { thickness: null, error: "Thickness must be a positive number." };
  }

  return { thickness: value, error: null };
}

/**
 * Validates raw, mapped CSV rows (all strings, as PapaParse produces them).
 * Used client-side after the user maps CSV columns to our fields.
 *
 * `existingReadings` (already saved for this CML) and duplicates within the
 * uploaded file itself are both checked: a row matching an existing reading,
 * or matching an earlier row in the same file, on (readingDate, thickness)
 * is flagged and excluded from validRows rather than silently imported or
 * silently dropped.
 */
export function validateReadingRows(
  rows: RawReadingRow[],
  existingReadings: ExistingReadingKey[] = [],
): ValidateReadingRowsResult {
  const slashFormat = inferSlashDateFormat(rows.map((row) => row.readingDate));

  const existingKeys = new Set(
    existingReadings.map((reading) => makeDuplicateKey(reading.readingDate, reading.thickness)),
  );
  const seenInFile = new Set<string>();

  const validRows: ValidateReadingRowsResult["validRows"] = [];
  const invalidRows: RowValidationError[] = [];

  rows.forEach((row, index) => {
    const rowNumber = index + 1;
    const errors: string[] = [];

    const { isoDate, error: dateError } = parseReadingDate(row.readingDate, slashFormat);
    if (dateError) {
      errors.push(dateError);
    } else if (isoDate && isFutureIsoDate(isoDate)) {
      errors.push("Reading date cannot be in the future.");
    }

    const { thickness, error: thicknessError } = validateThickness(row.thickness);
    if (thicknessError) {
      errors.push(thicknessError);
    }

    // Duplicate identity only makes sense once date/thickness themselves are
    // valid; an unparseable date or thickness has no key to compare.
    if (errors.length === 0 && isoDate !== null && thickness !== null) {
      const key = makeDuplicateKey(isoDate, thickness);

      if (existingKeys.has(key)) {
        errors.push("Duplicate reading — this date and thickness already exists for this CML.");
      } else if (seenInFile.has(key)) {
        errors.push(
          "Duplicate reading — this date and thickness appears more than once in this file.",
        );
      } else {
        seenInFile.add(key);
      }
    }

    if (errors.length > 0 || isoDate === null || thickness === null) {
      invalidRows.push({ rowNumber, errors });
      return;
    }

    validRows.push({
      rowNumber,
      row: {
        readingDate: isoDate,
        thickness,
        inspectorName: row.inspectorName.trim() || null,
        notes: row.notes.trim() || null,
      },
    });
  });

  return { validRows, invalidRows };
}

/**
 * Re-validates an already-normalized row (server-side defense in depth).
 * Does not re-run date-format inference — the client is expected to have
 * already normalized dates to ISO before sending.
 */
export function revalidateNormalizedRow(
  row: NormalizedReadingRow,
  rowNumber: number,
  now: Date = new Date(),
): RowValidationError | null {
  const errors: string[] = [];

  if (!ISO_DATE_PATTERN.test(row.readingDate)) {
    errors.push("Reading date is not a valid ISO (YYYY-MM-DD) date.");
  } else {
    const date = new Date(`${row.readingDate}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime())) {
      errors.push("Reading date is not a valid date.");
    } else if (date.getTime() > now.getTime()) {
      errors.push("Reading date cannot be in the future.");
    }
  }

  if (!Number.isFinite(row.thickness) || row.thickness <= 0) {
    errors.push("Thickness must be a positive number.");
  }

  return errors.length > 0 ? { rowNumber, errors } : null;
}
