import { NextResponse } from "next/server";
import { calculateCmlCondition } from "@/lib/calculations/cml-condition";
import { getCurrentUser } from "@/lib/current-user";
import { launchPdfBrowser, PdfBrowserLaunchError } from "@/lib/pdf/browser";
import { renderCmlReportHtml } from "@/lib/pdf/reportTemplate";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    return NextResponse.json({ error: "You must be logged in." }, { status: 401 });
  }

  const cmlId = new URL(request.url).searchParams.get("cmlId");

  if (!cmlId) {
    return NextResponse.json({ error: "cmlId query parameter is required." }, { status: 400 });
  }

  // Walk the full ownership chain: CML -> Equipment -> Facility -> Organization.
  // A report is not exempt from this check just because it's "just a PDF."
  const cml = await prisma.cML.findFirst({
    where: { id: cmlId, equipment: { facility: { organizationId: currentUser.organizationId } } },
    include: {
      equipment: { include: { facility: { include: { organization: true } } } },
      readings: { orderBy: { readingDate: "asc" } },
    },
  });

  if (!cml) {
    return NextResponse.json({ error: "CML not found." }, { status: 404 });
  }

  const installOrCreatedDate = cml.equipment.installDate ?? cml.createdAt;

  const condition = calculateCmlCondition({
    nominalThickness: cml.nominalThickness.toNumber(),
    minimumRequiredThickness: cml.minimumRequiredThickness.toNumber(),
    inspectionCode: cml.inspectionCode,
    installOrCreatedDate,
    readings: cml.readings.map((reading) => ({
      readingDate: reading.readingDate,
      thickness: reading.thickness.toNumber(),
    })),
  });

  const now = Date.now();
  const isOverdueByDate =
    condition.dueDateResult.dueDate !== null && condition.dueDateResult.dueDate.getTime() < now;
  const isOverdueByNegativeLife =
    condition.lifeResult.status === "OK" && (condition.lifeResult.remainingLifeYears ?? 0) < 0;
  const isOverdue = isOverdueByDate || isOverdueByNegativeLife;

  const html = renderCmlReportHtml({
    organizationName: cml.equipment.facility.organization.name,
    facilityName: cml.equipment.facility.name,
    equipmentTag: cml.equipment.tag,
    cmlLabel: cml.label,
    nominalThickness: cml.nominalThickness.toNumber(),
    minimumRequiredThickness: cml.minimumRequiredThickness.toNumber(),
    inspectionCode: cml.inspectionCode,
    status: cml.status,
    corrosionRate: condition.rateResult.insufficientData ? null : condition.rateResult.rate,
    corrosionMethod: condition.rateResult.insufficientData ? null : condition.rateResult.method,
    remainingLifeYears: condition.lifeResult.remainingLifeYears,
    lifeStatus: condition.lifeResult.status,
    isOverdue,
    dueDateIso: condition.dueDateResult.dueDate
      ? condition.dueDateResult.dueDate.toISOString().slice(0, 10)
      : null,
    readings: [...cml.readings].reverse().map((reading) => ({
      readingDateIso: reading.readingDate.toISOString().slice(0, 10),
      thickness: reading.thickness.toNumber(),
      inspectorName: reading.inspectorName,
      notes: reading.notes,
    })),
    generatedAtIso: new Date().toISOString(),
  });

  let browser;
  try {
    browser = await launchPdfBrowser();
  } catch (error) {
    console.error("[generate-pdf] Failed to launch the PDF rendering browser.", error);
    const message =
      error instanceof PdfBrowserLaunchError
        ? error.message
        : "Failed to launch the PDF rendering browser.";
    return NextResponse.json({ error: message }, { status: 500 });
  }

  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "load" });
    const pdfBuffer = await page.pdf({
      format: "A4",
      printBackground: true,
      margin: { top: "20mm", bottom: "20mm", left: "15mm", right: "15mm" },
    });

    const safeFilename = cml.label.replace(/[^a-zA-Z0-9-_]+/g, "_");
    const pdfBlob = new Blob([new Uint8Array(pdfBuffer)], { type: "application/pdf" });

    return new NextResponse(pdfBlob, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="CML-Report-${safeFilename}.pdf"`,
      },
    });
  } catch (error) {
    console.error("[generate-pdf] Failed to render the PDF.", error);
    return NextResponse.json(
      { error: "Failed to generate the PDF report. Please try again." },
      { status: 500 },
    );
  } finally {
    try {
      await browser.close();
    } catch (closeError) {
      console.error("[generate-pdf] Failed to close the browser.", closeError);
    }
  }
}
