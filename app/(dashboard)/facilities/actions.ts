"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";

export type CreateFacilityResult = { success: true } | { success: false; error: string };

interface CreateFacilityInput {
  name: string;
  location: string;
}

const MAX_FIELD_LENGTH = 200;

export async function createFacility(input: CreateFacilityInput): Promise<CreateFacilityResult> {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    return { success: false, error: "You must be logged in." };
  }

  const name = input.name.trim();
  const location = input.location.trim();

  if (!name) {
    return { success: false, error: "Facility name is required." };
  }

  if (name.length > MAX_FIELD_LENGTH) {
    return { success: false, error: `Facility name must be ${MAX_FIELD_LENGTH} characters or fewer.` };
  }

  if (location.length > MAX_FIELD_LENGTH) {
    return { success: false, error: `Location must be ${MAX_FIELD_LENGTH} characters or fewer.` };
  }

  try {
    await prisma.facility.create({
      data: {
        organizationId: currentUser.organizationId,
        name,
        location: location || null,
      },
    });
  } catch (error) {
    console.error("[facilities] Failed to create facility.", error);
    return { success: false, error: "Failed to create facility. Please try again." };
  }

  revalidatePath("/facilities");
  return { success: true };
}
