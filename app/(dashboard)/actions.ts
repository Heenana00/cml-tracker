"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function logout() {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut();

  if (error) {
    console.error("[logout] Supabase signOut failed.", error);
    throw new Error("Failed to sign out. Please try again.");
  }

  redirect("/login");
}
