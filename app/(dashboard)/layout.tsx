import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";
import { logout } from "./actions";

// This section is authenticated and reads the session on every request; it
// must never be statically prerendered.
export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    redirect("/login");
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    include: { organization: true },
  });

  if (!dbUser) {
    console.error(
      `[dashboard] Authenticated Supabase user ${user.id} (${user.email ?? "unknown email"}) has ` +
        "no matching Prisma User record.",
    );
    redirect("/login");
  }

  return (
    <div className="flex min-h-full flex-col">
      <header className="flex items-center justify-between border-b px-6 py-4">
        <div className="flex items-center gap-6">
          <div>
            <p className="font-semibold">{dbUser.organization.name}</p>
            <p className="text-sm text-gray-600">{dbUser.email}</p>
          </div>
          <nav className="flex gap-4 text-sm">
            <Link href="/dashboard" className="underline">
              Dashboard
            </Link>
            <Link href="/facilities" className="underline">
              Facilities
            </Link>
          </nav>
        </div>
        <form action={logout}>
          <button type="submit" className="rounded border px-3 py-1.5 text-sm">
            Log out
          </button>
        </form>
      </header>
      <main className="flex-1 p-6">{children}</main>
    </div>
  );
}
