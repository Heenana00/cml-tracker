import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import {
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

  try {
    await prisma.$transaction(
      body.rows.map((row) =>
        prisma.reading.create({
          data: {
            cmlId: cml.id,
            readingDate: new Date(`${row.readingDate}T00:00:00.000Z`),
            thickness: row.thickness,
            inspectorName: row.inspectorName,
            notes: row.notes,
          },
        }),
      ),
    );
  } catch (error) {
    console.error("[import-csv] Failed to bulk-insert readings.", error);
    return NextResponse.json(
      { success: false, error: "Failed to import readings. Please try again." },
      { status: 500 },
    );
  }

  revalidatePath(`/cmls/${cml.id}`);

  return NextResponse.json({ success: true, imported: body.rows.length });
}
