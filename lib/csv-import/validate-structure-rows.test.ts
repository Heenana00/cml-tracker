import { describe, expect, it } from "vitest";
import {
  revalidateNormalizedStructureRow,
  validateStructureRows,
  type NormalizedStructureRow,
  type RawStructureRow,
} from "./validate-structure-rows";

const ALLOWED_CODES = new Set(["API_510", "API_570", "API_653", "OTHER"]);
function isInspectionCode(value: string): boolean {
  return ALLOWED_CODES.has(value);
}

function row(overrides: Partial<RawStructureRow> = {}): RawStructureRow {
  return {
    facility: "Example Plant",
    equipmentTag: "V-101",
    cmlLabel: "CML-1-North",
    nominalThickness: "12.700",
    minimumThickness: "9.500",
    inspectionCode: "API_510",
    ...overrides,
  };
}

describe("validateStructureRows", () => {
  it("accepts a valid row matching the current facility", () => {
    const result = validateStructureRows([row()], "Example Plant", isInspectionCode);

    expect(result.invalidRows).toHaveLength(0);
    expect(result.validRows).toHaveLength(1);
    expect(result.validRows[0].row).toEqual({
      equipmentTag: "V-101",
      cmlLabel: "CML-1-North",
      nominalThickness: 12.7,
      minimumThickness: 9.5,
      inspectionCode: "API_510",
    });
  });

  it("matches the facility name case-insensitively and trims whitespace", () => {
    const result = validateStructureRows(
      [row({ facility: "  example plant  " })],
      "Example Plant",
      isInspectionCode,
    );

    expect(result.invalidRows).toHaveLength(0);
    expect(result.validRows).toHaveLength(1);
  });

  it("rejects a row whose facility does not match the current facility", () => {
    const result = validateStructureRows(
      [row({ facility: "Some Other Plant" })],
      "Example Plant",
      isInspectionCode,
    );

    expect(result.validRows).toHaveLength(0);
    expect(result.invalidRows).toHaveLength(1);
    expect(result.invalidRows[0].errors[0]).toMatch(/does not match the current facility/);
  });

  it("rejects a missing equipmentTag", () => {
    const result = validateStructureRows(
      [row({ equipmentTag: "" })],
      "Example Plant",
      isInspectionCode,
    );
    expect(result.invalidRows[0].errors).toContain("Missing equipmentTag.");
  });

  it("rejects a missing cmlLabel", () => {
    const result = validateStructureRows(
      [row({ cmlLabel: "" })],
      "Example Plant",
      isInspectionCode,
    );
    expect(result.invalidRows[0].errors).toContain("Missing cmlLabel.");
  });

  it("rejects a non-numeric nominalThickness", () => {
    const result = validateStructureRows(
      [row({ nominalThickness: "abc" })],
      "Example Plant",
      isInspectionCode,
    );
    expect(result.invalidRows[0].errors).toContain("nominalThickness is not a number.");
  });

  it("rejects a zero or negative minimumThickness", () => {
    const result = validateStructureRows(
      [row({ minimumThickness: "0" })],
      "Example Plant",
      isInspectionCode,
    );
    expect(result.invalidRows[0].errors).toContain("minimumThickness must be a positive number.");
  });

  it("rejects minimumThickness >= nominalThickness", () => {
    const result = validateStructureRows(
      [row({ nominalThickness: "9.5", minimumThickness: "9.5" })],
      "Example Plant",
      isInspectionCode,
    );
    expect(result.invalidRows[0].errors).toContain(
      "minimumThickness must be less than nominalThickness.",
    );
  });

  it("rejects an invalid inspectionCode", () => {
    const result = validateStructureRows(
      [row({ inspectionCode: "MADE_UP_CODE" })],
      "Example Plant",
      isInspectionCode,
    );
    expect(result.invalidRows[0].errors).toContain('Invalid inspectionCode "MADE_UP_CODE".');
  });

  it("does not truncate or reformat equipmentTag/cmlLabel beyond trimming", () => {
    const result = validateStructureRows(
      [row({ equipmentTag: "  V-101  ", cmlLabel: "  CML-1-North  " })],
      "Example Plant",
      isInspectionCode,
    );

    expect(result.validRows[0].row.equipmentTag).toBe("V-101");
    expect(result.validRows[0].row.cmlLabel).toBe("CML-1-North");
  });

  it("reports every error for a row with multiple problems, not just the first", () => {
    const result = validateStructureRows(
      [row({ equipmentTag: "", nominalThickness: "abc", inspectionCode: "" })],
      "Example Plant",
      isInspectionCode,
    );

    expect(result.invalidRows[0].errors).toEqual(
      expect.arrayContaining([
        "Missing equipmentTag.",
        "nominalThickness is not a number.",
        "Missing inspectionCode.",
      ]),
    );
  });
});

describe("revalidateNormalizedStructureRow", () => {
  function normalized(overrides: Partial<NormalizedStructureRow> = {}): NormalizedStructureRow {
    return {
      equipmentTag: "V-101",
      cmlLabel: "CML-1-North",
      nominalThickness: 12.7,
      minimumThickness: 9.5,
      inspectionCode: "API_510",
      ...overrides,
    };
  }

  it("accepts a valid normalized row", () => {
    expect(revalidateNormalizedStructureRow(normalized(), 1, isInspectionCode)).toBeNull();
  });

  it("rejects a non-positive nominalThickness", () => {
    const result = revalidateNormalizedStructureRow(
      normalized({ nominalThickness: -1 }),
      1,
      isInspectionCode,
    );
    expect(result?.errors).toContain("nominalThickness must be a positive number.");
  });

  it("rejects minimumThickness >= nominalThickness", () => {
    const result = revalidateNormalizedStructureRow(
      normalized({ nominalThickness: 5, minimumThickness: 5 }),
      1,
      isInspectionCode,
    );
    expect(result?.errors).toContain("minimumThickness must be less than nominalThickness.");
  });

  it("rejects an invalid inspectionCode", () => {
    const result = revalidateNormalizedStructureRow(
      normalized({ inspectionCode: "NOT_REAL" }),
      1,
      isInspectionCode,
    );
    expect(result?.errors).toContain('Invalid inspectionCode "NOT_REAL".');
  });
});
