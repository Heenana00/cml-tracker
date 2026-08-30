import { describe, expect, it } from "vitest";
import { validateReadingRows, type RawReadingRow } from "./validate-reading-rows";

function row(overrides: Partial<RawReadingRow> = {}): RawReadingRow {
  return {
    readingDate: "2024-01-01",
    thickness: "9.5",
    inspectorName: "",
    notes: "",
    ...overrides,
  };
}

describe("validateReadingRows - duplicate detection", () => {
  it("flags a row as duplicate when it matches an existing DB reading on (date, thickness)", () => {
    const existingReadings = [{ readingDate: "2024-01-01", thickness: 9.5 }];
    const result = validateReadingRows(
      [row({ readingDate: "2024-01-01", thickness: "9.5" })],
      existingReadings,
    );

    expect(result.validRows).toHaveLength(0);
    expect(result.invalidRows).toHaveLength(1);
    expect(result.invalidRows[0].errors).toEqual([
      "Duplicate reading — this date and thickness already exists for this CML.",
    ]);
  });

  it("does NOT flag a row as duplicate when the date matches but thickness differs", () => {
    const existingReadings = [{ readingDate: "2024-01-01", thickness: 9.5 }];
    const result = validateReadingRows(
      [row({ readingDate: "2024-01-01", thickness: "9.8" })],
      existingReadings,
    );

    expect(result.invalidRows).toHaveLength(0);
    expect(result.validRows).toHaveLength(1);
    expect(result.validRows[0].row.thickness).toBe(9.8);
  });

  it("flags the second occurrence within the same CSV as duplicate, keeping the first valid", () => {
    const rows = [
      row({ readingDate: "2024-01-01", thickness: "9.5" }),
      row({ readingDate: "2024-01-01", thickness: "9.5" }),
    ];
    const result = validateReadingRows(rows);

    expect(result.validRows).toHaveLength(1);
    expect(result.validRows[0].rowNumber).toBe(1);

    expect(result.invalidRows).toHaveLength(1);
    expect(result.invalidRows[0].rowNumber).toBe(2);
    expect(result.invalidRows[0].errors).toEqual([
      "Duplicate reading — this date and thickness appears more than once in this file.",
    ]);
  });

  it("still flags a duplicate when inspectorName/notes differ (they are not part of duplicate identity)", () => {
    const existingReadings = [{ readingDate: "2024-01-01", thickness: 9.5 }];
    const result = validateReadingRows(
      [
        row({
          readingDate: "2024-01-01",
          thickness: "9.5",
          inspectorName: "Someone Else",
          notes: "Completely different notes",
        }),
      ],
      existingReadings,
    );

    expect(result.validRows).toHaveLength(0);
    expect(result.invalidRows).toHaveLength(1);
    expect(result.invalidRows[0].errors).toEqual([
      "Duplicate reading — this date and thickness already exists for this CML.",
    ]);
  });

  it("does not report a duplicate error for a row that already has another validation error", () => {
    // Missing thickness: should be rejected for the missing-thickness reason
    // only, never additionally registered into/checked against duplicates.
    const rows = [
      row({ readingDate: "2024-01-01", thickness: "" }),
      row({ readingDate: "2024-01-01", thickness: "" }),
    ];
    const result = validateReadingRows(rows);

    expect(result.validRows).toHaveLength(0);
    expect(result.invalidRows).toHaveLength(2);
    expect(result.invalidRows[0].errors).toEqual(["Missing thickness."]);
    expect(result.invalidRows[1].errors).toEqual(["Missing thickness."]);
  });
});

describe("validateReadingRows - existing behavior preserved", () => {
  it("still rejects a missing thickness", () => {
    const result = validateReadingRows([row({ thickness: "" })]);
    expect(result.invalidRows[0].errors).toEqual(["Missing thickness."]);
  });

  it("still rejects a non-numeric thickness", () => {
    const result = validateReadingRows([row({ thickness: "abc" })]);
    expect(result.invalidRows[0].errors).toEqual(["Thickness is not a number."]);
  });

  it("still rejects a negative thickness", () => {
    const result = validateReadingRows([row({ thickness: "-1" })]);
    expect(result.invalidRows[0].errors).toEqual(["Thickness must be a positive number."]);
  });

  it("still rejects an unparseable date", () => {
    const result = validateReadingRows([row({ readingDate: "not-a-date" })]);
    expect(result.invalidRows[0].errors).toEqual([
      "Unrecognized date format — use YYYY-MM-DD.",
    ]);
  });

  it("still rejects a future date", () => {
    const farFuture = new Date(Date.now() + 1000 * 60 * 60 * 24 * 365 * 5)
      .toISOString()
      .slice(0, 10);
    const result = validateReadingRows([row({ readingDate: farFuture })]);
    expect(result.invalidRows[0].errors).toEqual(["Reading date cannot be in the future."]);
  });

  it("still flags a genuinely ambiguous slash date instead of guessing", () => {
    const rows = [
      row({ readingDate: "01/02/2024" }),
      row({ readingDate: "03/04/2024", thickness: "9.8" }),
    ];
    const result = validateReadingRows(rows);

    expect(result.validRows).toHaveLength(0);
    expect(result.invalidRows).toHaveLength(2);
    for (const invalid of result.invalidRows) {
      expect(invalid.errors[0]).toMatch(/ambiguous/i);
    }
  });

  it("still accepts a valid row with no existing readings and no in-file duplicates", () => {
    const result = validateReadingRows([row()]);
    expect(result.invalidRows).toHaveLength(0);
    expect(result.validRows).toHaveLength(1);
  });
});
