"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { organizationCookieName, requireUser } from "@/lib/auth";

export async function switchOrganization(formData: FormData) {
  const parsedOrganizationId = z
    .string()
    .uuid()
    .safeParse(formData.get("organizationId"));
  if (!parsedOrganizationId.success) {
    throw new Error("Bitte wähle ein gültiges Unternehmen.");
  }

  const { supabase, user } = await requireUser();
  const { data: membership, error } = await supabase
    .from("organization_members")
    .select("organization_id")
    .eq("organization_id", parsedOrganizationId.data)
    .eq("user_id", user.id)
    .eq("is_active", true)
    .maybeSingle();

  if (error) {
    console.error("Could not validate organization switch", {
      code: error.code,
    });
    throw new Error("Die Unternehmenszuordnung konnte nicht geprüft werden.");
  }
  if (!membership) {
    throw new Error("Du bist diesem Unternehmen nicht zugeordnet.");
  }

  const cookieStore = await cookies();
  cookieStore.set(organizationCookieName, membership.organization_id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });

  redirect("/dashboard");
}
