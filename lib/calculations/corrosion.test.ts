import { describe, expect, it } from "vitest";
import {
  calculateCorrosionRate,
  calculateNextInspectionDueDate,
  calculateRemainingLife,
} from "./corrosion";

describe("calculateCorrosionRate", () => {
  it("throws a clear error when readings are not sorted ascending", () => {
    const readings = [
      { date: new Date("2023-01-01"), thickness: 10 },
      { date: new Date("2020-01-01"), thickness: 11 },
    ];

    expect(() => calculateCorrosionRate(readings, 12, new Date("2015-01-01"))).toThrow(
      /sorted ascending/i,
    );
  });

  it("returns insufficientData for zero readings", () => {
    const result = calculateCorrosionRate([], 12, new Date("2015-01-01"));
    expect(result).toEqual({ rate: null, method: "LT", insufficientData: true });
  });

  it("returns only LT-CR for a single reading", () => {
    // installDate 2016-01-01 -> reading 2024-01-01 is exactly 8.0 years
    // (2016 and 2020 are leap years in that span: 6*365 + 2*366 = 2922 days;
    // 2922 / 365.25 = 8.0 exactly).
    const result = calculateCorrosionRate(
      [{ date: new Date("2024-01-01"), thickness: 18.0 }],
      20.0,
      new Date("2016-01-01"),
    );

    expect(result.insufficientData).toBe(false);
    expect(result.method).toBe("LT");
    // (20.000 - 18.000) / 8.0 = 0.250
    expect(result.rate).toBeCloseTo(0.25, 6);
  });

  it("reports ST as governing when corrosion has accelerated (ST-CR > LT-CR)", () => {
    // LT: install 2015-01-01 -> latest 2023-01-01 = 8.0 years exactly (see above).
    // LT-CR = (12.700 - 9.800) / 8.0 = 0.3625
    // ST: 2022-01-01 -> 2023-01-01 = 365 days / 365.25 = 0.999315537...  years
    // ST-CR = (11.000 - 9.800) / 0.999315537 = 1.200822... (>> LT-CR)
    const readings = [
      { date: new Date("2022-01-01"), thickness: 11.0 },
      { date: new Date("2023-01-01"), thickness: 9.8 },
    ];

    const result = calculateCorrosionRate(readings, 12.7, new Date("2015-01-01"));

    expect(result.insufficientData).toBe(false);
    expect(result.method).toBe("ST");
    expect(result.rate).toBeCloseTo(1.200822, 5);
  });

  it("reports LT as governing when it exceeds ST-CR (ST is still computed, just not returned)", () => {
    // LT: install 2015-01-01 -> latest 2023-01-01 = 8.0 years exactly.
    // LT-CR = (12.700 - 10.400) / 8.0 = 0.2875
    // ST: 2020-01-01 -> 2023-01-01 = 1096 days / 365.25 = 3.0006844... years
    // ST-CR = (11.000 - 10.400) / 3.0006844 = 0.199954...  (< LT-CR)
    const readings = [
      { date: new Date("2020-01-01"), thickness: 11.0 },
      { date: new Date("2023-01-01"), thickness: 10.4 },
    ];

    const result = calculateCorrosionRate(readings, 12.7, new Date("2015-01-01"));

    expect(result.insufficientData).toBe(false);
    expect(result.method).toBe("LT");
    expect(result.rate).toBeCloseTo(0.2875, 6);
  });

  it("returns insufficientData rather than dividing by zero when the single reading date equals the install date", () => {
    const sameDate = new Date("2020-06-01");
    const result = calculateCorrosionRate([{ date: sameDate, thickness: 10 }], 12, sameDate);

    expect(result).toEqual({ rate: null, method: "LT", insufficientData: true });
  });

  it("falls back to LT-CR (not NaN/Infinity) when the two most recent readings share the same date", () => {
    const sameDate = new Date("2022-06-01");
    const readings = [
      { date: new Date("2018-06-01"), thickness: 11.5 },
      { date: sameDate, thickness: 11.5 }, // duplicate same-day reading
    ];

    // LT: install 2015-01-01 -> 2022-06-01. Years elapsed is > 0, so LT-CR is
    // usable; ST's elapsed time is exactly 0, so ST is unusable and excluded
    // rather than dividing by zero.
    const result = calculateCorrosionRate(readings, 12.7, new Date("2015-01-01"));

    expect(result.insufficientData).toBe(false);
    expect(result.method).toBe("LT");
    expect(Number.isFinite(result.rate)).toBe(true);
  });
});

describe("calculateRemainingLife", () => {
  it("returns INSUFFICIENT_DATA when corrosionRate is null", () => {
    expect(calculateRemainingLife(10, 8, null)).toEqual({
      remainingLifeYears: null,
      status: "INSUFFICIENT_DATA",
    });
  });

  it("returns NO_ACTIVE_CORROSION when corrosionRate is zero", () => {
    expect(calculateRemainingLife(10, 8, 0)).toEqual({
      remainingLifeYears: null,
      status: "NO_ACTIVE_CORROSION",
    });
  });

  it("returns NO_ACTIVE_CORROSION when corrosionRate is negative (thickness increased)", () => {
    expect(calculateRemainingLife(10, 8, -0.05)).toEqual({
      remainingLifeYears: null,
      status: "NO_ACTIVE_CORROSION",
    });
  });

  it("computes positive remaining life when thickness is above minimum", () => {
    // (18.000 - 15.000) / 0.250 = 12.0
    const result = calculateRemainingLife(18.0, 15.0, 0.25);
    expect(result.status).toBe("OK");
    expect(result.remainingLifeYears).toBeCloseTo(12.0, 6);
  });

  it("does NOT clamp remaining life to zero when current thickness is already below minimum", () => {
    // (7.000 - 8.000) / 0.5 = -2.0 -- must stay negative, not clamp to 0.
    const result = calculateRemainingLife(7.0, 8.0, 0.5);
    expect(result.status).toBe("OK");
    expect(result.remainingLifeYears).toBeCloseTo(-2.0, 6);
    expect(result.remainingLifeYears).toBeLessThan(0);
  });
});

describe("calculateNextInspectionDueDate", () => {
  it("returns a null dueDate when remainingLifeYears is null (insufficient data)", () => {
    expect(
      calculateNextInspectionDueDate(null, new Date("2024-01-01"), "API_510"),
    ).toEqual({ dueDate: null, cappedByCode: false });
  });

  it("returns a null dueDate when remainingLifeYears is negative (already overdue), never a fabricated date", () => {
    expect(
      calculateNextInspectionDueDate(-2, new Date("2024-01-01"), "API_570"),
    ).toEqual({ dueDate: null, cappedByCode: false });
  });

  it("is NOT capped when half the remaining life is below the code's max interval", () => {
    // remainingLifeYears=12 -> half=6, cap(API_510)=10 -> 6 < 10, not capped.
    // interval = 6.0 years = 6 * 365.25 = 2191.5 days from 2024-01-01.
    // Cross-check: calendar span 2024-01-01 -> 2030-01-01 is 2192 actual
    // days (2024 and 2028 are leap: 366+365+365+365+366+365=2192), and our
    // 365.25-based formula gives 2191.5, i.e. 12 hours short of that span,
    // landing at 2029-12-31T12:00:00.000Z.
    const result = calculateNextInspectionDueDate(12, new Date("2024-01-01"), "API_510");

    expect(result.cappedByCode).toBe(false);
    expect(result.dueDate?.toISOString()).toBe("2029-12-31T12:00:00.000Z");
  });

  it("IS capped when half the remaining life exceeds the code's max interval", () => {
    // remainingLifeYears=30 -> half=15, cap(OTHER)=5 -> 15 > 5, capped at 5.
    // interval = 5.0 years = 5 * 365.25 = 1826.25 days from 2020-01-01.
    // Cross-check: calendar span 2020-01-01 -> 2025-01-01 is 1827 actual
    // days (2020 and 2024 are leap: 366+365+365+365+366=1827), and our
    // 365.25-based formula gives 1826.25, i.e. 18 hours short of that span,
    // landing at 2024-12-31T06:00:00.000Z.
    const result = calculateNextInspectionDueDate(30, new Date("2020-01-01"), "OTHER");

    expect(result.cappedByCode).toBe(true);
    expect(result.dueDate?.toISOString()).toBe("2024-12-31T06:00:00.000Z");
  });
});

describe("end-to-end: readings -> corrosion rate -> remaining life -> next due date", () => {
  it("matches hand-calculated arithmetic for a single-reading CML", () => {
    // Equipment installDate: 2016-01-01
    // CML: nominalThickness 20.000 mm, minimumRequiredThickness 15.000 mm
    // One reading: 2024-01-01, thickness 18.000 mm (also "currentThickness")
    // Inspection code: API_510 (max interval 10 years)
    //
    // Step 1 - corrosion rate (LT-CR, only 1 reading):
    //   years = 2922 days / 365.25 = 8.0 exactly
    //   rate  = (20.000 - 18.000) / 8.0 = 0.250 mm/year
    //
    // Step 2 - remaining life:
    //   (18.000 - 15.000) / 0.250 = 12.0 years
    //
    // Step 3 - next due date:
    //   half-life = 12.0 / 2 = 6.0 years, cap = 10 -> not capped
    //   6.0 years = 2191.5 days from 2024-01-01 -> 2029-12-31T12:00:00.000Z
    const installDate = new Date("2016-01-01");
    const readings = [{ date: new Date("2024-01-01"), thickness: 18.0 }];
    const nominalThickness = 20.0;
    const minimumRequiredThickness = 15.0;
    const currentThickness = 18.0;

    const rateResult = calculateCorrosionRate(readings, nominalThickness, installDate);
    expect(rateResult.insufficientData).toBe(false);
    expect(rateResult.method).toBe("LT");
    expect(rateResult.rate).toBeCloseTo(0.25, 6);

    const lifeResult = calculateRemainingLife(
      currentThickness,
      minimumRequiredThickness,
      rateResult.rate,
    );
    expect(lifeResult.status).toBe("OK");
    expect(lifeResult.remainingLifeYears).toBeCloseTo(12.0, 6);

    const dueDateResult = calculateNextInspectionDueDate(
      lifeResult.remainingLifeYears,
      readings[readings.length - 1].date,
      "API_510",
    );
    expect(dueDateResult.cappedByCode).toBe(false);
    expect(dueDateResult.dueDate?.toISOString()).toBe("2029-12-31T12:00:00.000Z");
  });
});
