"use server";

import { revalidatePath } from "next/cache";
import { EquipmentType, Prisma } from "@/app/generated/prisma/client";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";

export type CreateEquipmentResult = { success: true } | { success: false; error: string };

interface CreateEquipmentInput {
  facilityId: string;
  tag: string;
  description: string;
  equipmentType: string;
  material: string;
  installDate: string;
}

const EQUIPMENT_TYPES = new Set<string>(Object.values(EquipmentType));

function isEquipmentType(value: string): value is EquipmentType {
  return EQUIPMENT_TYPES.has(value);
}

export async function createEquipment(
  input: CreateEquipmentInput,
): Promise<CreateEquipmentResult> {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    return { success: false, error: "You must be logged in." };
  }

  const tag = input.tag.trim();
  const description = input.description.trim();
  const material = input.material.trim();

  if (!tag) {
    return { success: false, error: "Equipment tag is required." };
  }

  if (!isEquipmentType(input.equipmentType)) {
    return { success: false, error: "Invalid equipment type." };
  }

  let installDate: Date | null = null;

  if (input.installDate) {
    const parsed = new Date(input.installDate);
    if (Number.isNaN(parsed.getTime())) {
      return { success: false, error: "Invalid install date." };
    }
    installDate = parsed;
  }

  // Never trust a client-supplied facilityId: confirm it belongs to this
  // user's organization before creating anything against it.
  const facility = await prisma.facility.findFirst({
    where: { id: input.facilityId, organizationId: currentUser.organizationId },
    select: { id: true },
  });

  if (!facility) {
    return { success: false, error: "Facility not found." };
  }

  try {
    await prisma.equipment.create({
      data: {
        facilityId: facility.id,
        tag,
        description: description || null,
        equipmentType: input.equipmentType,
        material: material || null,
        installDate,
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return {
        success: false,
        error: `Equipment tag "${tag}" already exists for this facility.`,
      };
    }

    console.error("[equipment] Failed to create equipment.", error);
    return { success: false, error: "Failed to create equipment. Please try again." };
  }

  revalidatePath(`/facilities/${facility.id}`);
  return { success: true };
}
