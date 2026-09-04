import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";
import { logout } from "./actions";
import { DashboardNav } from "./dashboard-nav";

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
      <header className="flex items-center justify-between border-b border-gray-200 bg-white px-6 py-3">
        <div className="flex items-center gap-6">
          <div>
            <p className="font-semibold text-gray-900">CML Tracker</p>
            <p className="text-xs text-gray-500">
              {dbUser.organization.name} &middot; {dbUser.email}
            </p>
          </div>
          <DashboardNav />
        </div>
        <form action={logout}>
          <button
            type="submit"
            className="rounded-md border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Log out
          </button>
        </form>
      </header>
      <main className="flex-1 p-6">
        <div className="mx-auto w-full max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
