/**
 * Shared, framework-agnostic validation for bulk Equipment + CML structure
 * CSV imports. Used both client-side (raw CSV strings, straight off the
 * fixed-format template) and server-side (defense-in-depth re-validation).
 *
 * This is deliberately separate from validate-reading-rows.ts: it creates
 * Equipment/CML structure, never Readings, and unlike the reading import it
 * reports per-row skip reasons rather than rejecting the whole file on any
 * single invalid row.
 */

export const STRUCTURE_CSV_HEADERS = [
  "facility",
  "equipmentTag",
  "cmlLabel",
  "nominalThickness",
  "minimumThickness",
  "inspectionCode",
] as const;

export interface RawStructureRow {
  facility: string;
  equipmentTag: string;
  cmlLabel: string;
  nominalThickness: string;
  minimumThickness: string;
  inspectionCode: string;
}

export interface NormalizedStructureRow {
  equipmentTag: string;
  cmlLabel: string;
  nominalThickness: number;
  minimumThickness: number;
  inspectionCode: string;
}

export interface RowValidationError {
  rowNumber: number; // 1-based, matches CSV data-row order (excluding header)
  errors: string[];
}

export interface ValidateStructureRowsResult {
  validRows: Array<{ rowNumber: number; row: NormalizedStructureRow }>;
  invalidRows: RowValidationError[];
}

const MAX_FIELD_LENGTH = 200;

function validateThickness(raw: string, fieldLabel: string): { value: number | null; error: string | null } {
  const trimmed = raw.trim();

  if (!trimmed) {
    return { value: null, error: `Missing ${fieldLabel}.` };
  }

  const value = Number(trimmed);

  if (!Number.isFinite(value)) {
    return { value: null, error: `${fieldLabel} is not a number.` };
  }

  if (value <= 0) {
    return { value: null, error: `${fieldLabel} must be a positive number.` };
  }

  return { value, error: null };
}

/**
 * Validates raw, fixed-format CSV rows against the current facility's name
 * and the set of allowed inspection codes. `isInspectionCode` is injected
 * rather than imported from the Prisma-generated enum so this module stays
 * framework/runtime agnostic (usable from a plain client component bundle).
 */
export function validateStructureRows(
  rows: RawStructureRow[],
  currentFacilityName: string,
  isInspectionCode: (value: string) => boolean,
): ValidateStructureRowsResult {
  const normalizedFacilityName = currentFacilityName.trim().toLowerCase();

  const validRows: ValidateStructureRowsResult["validRows"] = [];
  const invalidRows: RowValidationError[] = [];

  rows.forEach((row, index) => {
    const rowNumber = index + 1;
    const errors: string[] = [];

    const facility = row.facility.trim();
    const equipmentTag = row.equipmentTag.trim();
    const cmlLabel = row.cmlLabel.trim();

    if (!facility) {
      errors.push("Missing facility.");
    } else if (facility.toLowerCase() !== normalizedFacilityName) {
      errors.push(
        `Facility "${facility}" does not match the current facility ("${currentFacilityName}").`,
      );
    }

    if (!equipmentTag) {
      errors.push("Missing equipmentTag.");
    } else if (equipmentTag.length > MAX_FIELD_LENGTH) {
      errors.push(`equipmentTag must be ${MAX_FIELD_LENGTH} characters or fewer.`);
    }

    if (!cmlLabel) {
      errors.push("Missing cmlLabel.");
    } else if (cmlLabel.length > MAX_FIELD_LENGTH) {
      errors.push(`cmlLabel must be ${MAX_FIELD_LENGTH} characters or fewer.`);
    }

    const { value: nominalThickness, error: nominalError } = validateThickness(
      row.nominalThickness,
      "nominalThickness",
    );
    if (nominalError) errors.push(nominalError);

    const { value: minimumThickness, error: minimumError } = validateThickness(
      row.minimumThickness,
      "minimumThickness",
    );
    if (minimumError) errors.push(minimumError);

    if (nominalThickness !== null && minimumThickness !== null && minimumThickness >= nominalThickness) {
      errors.push("minimumThickness must be less than nominalThickness.");
    }

    const inspectionCode = row.inspectionCode.trim();
    if (!inspectionCode) {
      errors.push("Missing inspectionCode.");
    } else if (!isInspectionCode(inspectionCode)) {
      errors.push(`Invalid inspectionCode "${inspectionCode}".`);
    }

    if (errors.length > 0) {
      invalidRows.push({ rowNumber, errors });
      return;
    }

    validRows.push({
      rowNumber,
      row: {
        equipmentTag,
        cmlLabel,
        nominalThickness: nominalThickness as number,
        minimumThickness: minimumThickness as number,
        inspectionCode,
      },
    });
  });

  return { validRows, invalidRows };
}

/**
 * Re-validates an already-normalized row (server-side defense in depth
 * against a tampered request). The facility name is not re-checked here —
 * the server route scopes the whole batch to one already ownership-verified
 * facilityId, not to per-row facility names.
 */
export function revalidateNormalizedStructureRow(
  row: NormalizedStructureRow,
  rowNumber: number,
  isInspectionCode: (value: string) => boolean,
): RowValidationError | null {
  const errors: string[] = [];

  if (!row.equipmentTag.trim()) {
    errors.push("Missing equipmentTag.");
  } else if (row.equipmentTag.length > MAX_FIELD_LENGTH) {
    errors.push(`equipmentTag must be ${MAX_FIELD_LENGTH} characters or fewer.`);
  }

  if (!row.cmlLabel.trim()) {
    errors.push("Missing cmlLabel.");
  } else if (row.cmlLabel.length > MAX_FIELD_LENGTH) {
    errors.push(`cmlLabel must be ${MAX_FIELD_LENGTH} characters or fewer.`);
  }

  if (!Number.isFinite(row.nominalThickness) || row.nominalThickness <= 0) {
    errors.push("nominalThickness must be a positive number.");
  }

  if (!Number.isFinite(row.minimumThickness) || row.minimumThickness <= 0) {
    errors.push("minimumThickness must be a positive number.");
  }

  if (
    Number.isFinite(row.nominalThickness) &&
    Number.isFinite(row.minimumThickness) &&
    row.minimumThickness >= row.nominalThickness
  ) {
    errors.push("minimumThickness must be less than nominalThickness.");
  }

  if (!isInspectionCode(row.inspectionCode)) {
    errors.push(`Invalid inspectionCode "${row.inspectionCode}".`);
  }

  return errors.length > 0 ? { rowNumber, errors } : null;
}
