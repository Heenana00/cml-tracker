"use server";

import { revalidatePath } from "next/cache";
import { InspectionCode, Prisma } from "@/app/generated/prisma/client";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";

export type CreateCmlResult = { success: true } | { success: false; error: string };

interface CreateCmlInput {
  equipmentId: string;
  label: string;
  nominalThickness: string;
  minimumRequiredThickness: string;
  inspectionCode: string;
}

const INSPECTION_CODES = new Set<string>(Object.values(InspectionCode));

function isInspectionCode(value: string): value is InspectionCode {
  return INSPECTION_CODES.has(value);
}

export async function createCml(input: CreateCmlInput): Promise<CreateCmlResult> {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    return { success: false, error: "You must be logged in." };
  }

  const label = input.label.trim();

  if (!label) {
    return { success: false, error: "CML label is required." };
  }

  if (!isInspectionCode(input.inspectionCode)) {
    return { success: false, error: "Invalid inspection code." };
  }

  const nominalThickness = Number(input.nominalThickness);
  const minimumRequiredThickness = Number(input.minimumRequiredThickness);

  if (!Number.isFinite(nominalThickness) || nominalThickness <= 0) {
    return { success: false, error: "Nominal thickness must be a positive number." };
  }

  if (!Number.isFinite(minimumRequiredThickness) || minimumRequiredThickness <= 0) {
    return {
      success: false,
      error: "Minimum required thickness must be a positive number.",
    };
  }

  if (minimumRequiredThickness >= nominalThickness) {
    return {
      success: false,
      error: "Minimum required thickness must be less than nominal thickness.",
    };
  }

  // Walk the full ownership chain: Equipment -> Facility -> Organization.
  // A shortcut check against equipment.facilityId alone would not confirm
  // that facility itself belongs to the current org.
  const equipment = await prisma.equipment.findFirst({
    where: {
      id: input.equipmentId,
      facility: { organizationId: currentUser.organizationId },
    },
    select: { id: true, facilityId: true },
  });

  if (!equipment) {
    return { success: false, error: "Equipment not found." };
  }

  try {
    await prisma.cML.create({
      data: {
        equipmentId: equipment.id,
        label,
        nominalThickness,
        minimumRequiredThickness,
        inspectionCode: input.inspectionCode,
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return {
        success: false,
        error: `CML label "${label}" already exists for this equipment.`,
      };
    }

    console.error("[cmls] Failed to create CML.", error);
    return { success: false, error: "Failed to create CML. Please try again." };
  }

  revalidatePath(`/facilities/${equipment.facilityId}/equipment/${equipment.id}`);
  return { success: true };
}
