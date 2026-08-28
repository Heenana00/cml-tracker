import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";

export interface CurrentUser {
  id: string;
  email: string;
  organizationId: string;
}

/**
 * Resolves the authenticated user's own organizationId from the verified
 * Supabase session, never from client-supplied input. Returns null if there
 * is no authenticated session or no matching application User record.
 */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  return prisma.user.findUnique({
    where: { id: user.id },
    select: { id: true, email: true, organizationId: true },
  });
}
