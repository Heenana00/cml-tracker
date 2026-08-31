import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import {
  makeDuplicateKey,
  revalidateNormalizedRow,
  type NormalizedReadingRow,
  type RowValidationError,
} from "@/lib/csv-import/validate-reading-rows";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";

interface ImportCsvRequestBody {
  cmlId: string;
  rows: NormalizedReadingRow[];
}

function isNormalizedReadingRow(value: unknown): value is NormalizedReadingRow {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const row = value as Record<string, unknown>;

  return (
    typeof row.readingDate === "string" &&
    typeof row.thickness === "number" &&
    (row.inspectorName === null || typeof row.inspectorName === "string") &&
    (row.notes === null || typeof row.notes === "string")
  );
}

function isImportCsvRequestBody(value: unknown): value is ImportCsvRequestBody {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const body = value as Record<string, unknown>;

  return (
    typeof body.cmlId === "string" &&
    Array.isArray(body.rows) &&
    body.rows.every(isNormalizedReadingRow)
  );
}

export async function POST(request: Request) {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    return NextResponse.json(
      { success: false, error: "You must be logged in." },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch (error) {
    console.error("[import-csv] Failed to parse request body.", error);
    return NextResponse.json({ success: false, error: "Invalid request body." }, { status: 400 });
  }

  if (!isImportCsvRequestBody(body)) {
    return NextResponse.json({ success: false, error: "Invalid request body." }, { status: 400 });
  }

  if (body.rows.length === 0) {
    return NextResponse.json({ success: false, error: "No rows to import." }, { status: 400 });
  }

  // Walk the full ownership chain: CML -> Equipment -> Facility -> Organization.
  // Never trust client-side validation alone for authorization.
  const cml = await prisma.cML.findFirst({
    where: {
      id: body.cmlId,
      equipment: { facility: { organizationId: currentUser.organizationId } },
    },
    select: { id: true },
  });

  if (!cml) {
    return NextResponse.json({ success: false, error: "CML not found." }, { status: 404 });
  }

  // Defense in depth: re-validate every row server-side too, even though the
  // client already validated them. Reject the whole batch on any failure
  // rather than partially importing.
  const rejectedRows = body.rows.reduce<RowValidationError[]>((acc, row, index) => {
    const result = revalidateNormalizedRow(row, index + 1);
    if (result) acc.push(result);
    return acc;
  }, []);

  if (rejectedRows.length > 0) {
    return NextResponse.json(
      {
        success: false,
        error: "Some rows failed server-side validation. No readings were imported.",
        rejectedRows,
      },
      { status: 422 },
    );
  }

  let importedCount: number;

  try {
    // Existence-check and insert happen inside one transaction so a
    // concurrent import of the same file lands against a consistent view of
    // the CML's readings, narrowing (though — without a DB unique
    // constraint, which is intentionally out of scope for this MVP fix —
    // not fully eliminating) the race between two simultaneous imports both
    // seeing "no duplicate yet" and both inserting.
    importedCount = await prisma.$transaction(async (tx) => {
      // One query for every existing reading on this CML, not one query per
      // incoming row — duplicate identity is (readingDate, thickness) only,
      // matching the client-side rule; inspectorName/notes are excluded.
      const existingReadings = await tx.reading.findMany({
        where: { cmlId: cml.id },
        select: { readingDate: true, thickness: true },
      });

      const existingKeys = new Set(
        existingReadings.map((reading) =>
          makeDuplicateKey(reading.readingDate.toISOString().slice(0, 10), reading.thickness.toNumber()),
        ),
      );

      const seenInBatch = new Set<string>();
      const rowsToInsert: NormalizedReadingRow[] = [];

      for (const row of body.rows) {
        const key = makeDuplicateKey(row.readingDate, row.thickness);

        // Skip rows that already exist in the DB, and skip repeat
        // occurrences of the same (date, thickness) within this same batch
        // -- neither is a validation error, and neither should fail the
        // batch or insert more than one copy.
        if (existingKeys.has(key) || seenInBatch.has(key)) {
          continue;
        }

        seenInBatch.add(key);
        rowsToInsert.push(row);
      }

      if (rowsToInsert.length === 0) {
        return 0;
      }

      const result = await tx.reading.createMany({
        data: rowsToInsert.map((row) => ({
          cmlId: cml.id,
          readingDate: new Date(`${row.readingDate}T00:00:00.000Z`),
          thickness: row.thickness,
          inspectorName: row.inspectorName,
          notes: row.notes,
        })),
      });

      return result.count;
    });
  } catch (error) {
    console.error("[import-csv] Failed to bulk-insert readings.", error);
    return NextResponse.json(
      { success: false, error: "Failed to import readings. Please try again." },
      { status: 500 },
    );
  }

  revalidatePath(`/cmls/${cml.id}`);

  return NextResponse.json({
    success: true,
    imported: importedCount,
    skippedDuplicates: body.rows.length - importedCount,
  });
}
