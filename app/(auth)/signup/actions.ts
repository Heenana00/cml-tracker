"use server";

import { Prisma, Role } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";

export type ProvisionOrganizationResult =
  | { success: true }
  | { success: false; error: string };

interface ProvisionOrganizationInput {
  organizationName: string;
  userId: string;
  email: string;
}

/**
 * Creates the Organization + User records for a just-signed-up Supabase Auth
 * user, in a single transaction. This must only ever run on the server.
 *
 * When a Supabase session already exists (email confirmation disabled or
 * auto-confirmed), the user id/email are re-derived from the verified
 * server-side session rather than trusted from the caller, since this action
 * can be reached directly and the caller-supplied values cannot otherwise be
 * proven authentic.
 */
export async function provisionOrganization(
  input: ProvisionOrganizationInput,
): Promise<ProvisionOrganizationResult> {
  const organizationName = input.organizationName.trim();

  if (!organizationName) {
    return { success: false, error: "Organization name is required." };
  }

  if (!input.userId || !input.email) {
    return { success: false, error: "A signed-up user is required." };
  }

  const supabase = await createClient();
  const {
    data: { user: verifiedUser },
  } = await supabase.auth.getUser();

  const userId = verifiedUser?.id ?? input.userId;
  const email = verifiedUser?.email ?? input.email;

  try {
    await prisma.$transaction(async (tx) => {
      const organization = await tx.organization.create({
        data: { name: organizationName },
      });

      await tx.user.create({
        data: {
          id: userId,
          organizationId: organization.id,
          email,
          role: Role.ADMIN,
        },
      });
    });

    return { success: true };
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      console.error(
        `[signup] Duplicate key while provisioning organization for Supabase user ${userId} (${email}). ` +
          "The Supabase Auth account was created but no Organization/User record exists for it. " +
          "Manual reconciliation may be required.",
        error,
      );
      return {
        success: false,
        error: "An account with this email already exists.",
      };
    }

    console.error(
      `[signup] Failed to provision Organization/User for Supabase user ${userId} (${email}) after a ` +
        "successful Supabase Auth signup. The Supabase Auth account now has no matching application " +
        "record. Manual reconciliation may be required.",
      error,
    );

    return {
      success: false,
      error:
        "Your account was created, but we could not finish setting up your organization. Please contact support.",
    };
  }
}
