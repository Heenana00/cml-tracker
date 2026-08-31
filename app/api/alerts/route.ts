import { NextResponse } from "next/server";
import { Resend } from "resend";
import { calculateCmlCondition, isCmlOverdue } from "@/lib/calculations/cml-condition";
import { renderAlertEmailHtml, renderAlertEmailSubject, type AlertCmlItem } from "@/lib/email/alertTemplate";
import { prisma } from "@/lib/prisma";

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

function getAppUrl(): string {
  if (process.env.APP_URL) return process.env.APP_URL;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "http://localhost:3000";
}

// vercel.json's cron config has no way to attach our custom X-Alert-Secret
// header. Vercel Cron instead automatically sends `Authorization: Bearer
// <CRON_SECRET>` on every scheduled invocation when a CRON_SECRET env var
// exists, so scheduled requests authenticate this way instead.
function isAuthorizedCronRequest(request: Request): boolean {
  const cronSecret = process.env.CRON_SECRET;
  return !!cronSecret && request.headers.get("authorization") === `Bearer ${cronSecret}`;
}

interface SendFailure {
  organizationName: string;
  recipient: string;
  reason: string;
}

export async function GET(request: Request) {
  const expectedSecret = process.env.ALERT_CRON_SECRET;

  if (!expectedSecret) {
    console.error("[alerts] ALERT_CRON_SECRET is not configured.");
    return NextResponse.json({ error: "Alert digest is not configured." }, { status: 500 });
  }

  const providedSecret = request.headers.get("X-Alert-Secret");
  const isManualRequestAuthorized = !!providedSecret && providedSecret === expectedSecret;

  if (!isManualRequestAuthorized && !isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const resendApiKey = process.env.RESEND_API_KEY;
  const fromEmail = process.env.RESEND_FROM_EMAIL;

  if (!resendApiKey || !fromEmail) {
    console.error("[alerts] RESEND_API_KEY or RESEND_FROM_EMAIL is not configured.");
    return NextResponse.json({ error: "Email sending is not configured." }, { status: 500 });
  }

  const resend = new Resend(resendApiKey);
  const appUrl = getAppUrl();
  const now = Date.now();

  // Two queries total, regardless of how many organizations/CMLs exist: one
  // for every Organization (so we can report how many were checked even if
  // some have zero CMLs), one for every CML org-wide with its Equipment ->
  // Facility -> Organization chain and Readings, in a single nested include.
  const [organizations, cmls] = await Promise.all([
    prisma.organization.findMany({ select: { id: true, name: true } }),
    prisma.cML.findMany({
      include: {
        equipment: { include: { facility: { include: { organization: true } } } },
        readings: { orderBy: { readingDate: "asc" } },
      },
    }),
  ]);

  const flaggedByOrg = new Map<string, { organizationName: string; items: AlertCmlItem[] }>();

  for (const cml of cmls) {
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

    const overdue = isCmlOverdue(condition, now);
    const dueSoon =
      !overdue &&
      condition.dueDateResult.dueDate !== null &&
      condition.dueDateResult.dueDate.getTime() - now <= THIRTY_DAYS_MS;

    if (!overdue && !dueSoon) {
      continue;
    }

    const organizationId = cml.equipment.facility.organizationId;
    const organizationName = cml.equipment.facility.organization.name;

    if (!flaggedByOrg.has(organizationId)) {
      flaggedByOrg.set(organizationId, { organizationName, items: [] });
    }

    flaggedByOrg.get(organizationId)?.items.push({
      cmlId: cml.id,
      facilityName: cml.equipment.facility.name,
      equipmentTag: cml.equipment.tag,
      cmlLabel: cml.label,
      isOverdue: overdue,
      remainingLifeYears: condition.lifeResult.remainingLifeYears,
      dueDateIso: condition.dueDateResult.dueDate
        ? condition.dueDateResult.dueDate.toISOString().slice(0, 10)
        : null,
    });
  }

  // Organizations with zero matching CMLs get no email at all -- fetching
  // recipients for them would be wasted work and there is nothing to send.
  const organizationIdsWithAlerts = Array.from(flaggedByOrg.keys());

  const admins =
    organizationIdsWithAlerts.length > 0
      ? await prisma.user.findMany({
          where: { organizationId: { in: organizationIdsWithAlerts }, role: "ADMIN" },
          select: { email: true, organizationId: true },
        })
      : [];

  const adminEmailsByOrg = new Map<string, string[]>();
  for (const admin of admins) {
    const emails = adminEmailsByOrg.get(admin.organizationId) ?? [];
    emails.push(admin.email);
    adminEmailsByOrg.set(admin.organizationId, emails);
  }

  let emailsSent = 0;
  const failures: SendFailure[] = [];

  for (const [organizationId, { organizationName, items }] of flaggedByOrg) {
    const recipients = adminEmailsByOrg.get(organizationId) ?? [];

    if (recipients.length === 0) {
      console.error(
        `[alerts] Organization "${organizationName}" (${organizationId}) has ${items.length} flagged CML(s) but no ADMIN users to notify.`,
      );
      failures.push({
        organizationName,
        recipient: "(none)",
        reason: "No ADMIN users found for this organization.",
      });
      continue;
    }

    const subject = renderAlertEmailSubject(items.length);
    const html = renderAlertEmailHtml({ organizationName, items, appUrl });

    // One failed send must not stop the rest of the digest run.
    for (const recipient of recipients) {
      try {
        const result = await resend.emails.send({ from: fromEmail, to: recipient, subject, html });

        if (result.error) {
          console.error(
            `[alerts] Resend API error sending to ${recipient} for organization "${organizationName}".`,
            result.error,
          );
          failures.push({ organizationName, recipient, reason: result.error.message });
          continue;
        }

        emailsSent += 1;
      } catch (error) {
        console.error(
          `[alerts] Unexpected error sending to ${recipient} for organization "${organizationName}".`,
          error,
        );
        failures.push({
          organizationName,
          recipient,
          reason: error instanceof Error ? error.message : "Unknown error.",
        });
      }
    }
  }

  return NextResponse.json({
    organizationsChecked: organizations.length,
    organizationsWithAlerts: flaggedByOrg.size,
    emailsSent,
    failures,
  });
}
