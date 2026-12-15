import { createClient } from "@/lib/supabase/server";

export type Role = "atleta" | "organizador" | "admin";

/** Usuário logado + papel (atleta/organizador/admin). */
export async function getSession() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { supabase, user: null, role: null as Role | null };
  const { data } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  return { supabase, user, role: (data?.role as Role | undefined) ?? "atleta" };
}

export const isOrganizer = (role: Role | null) => role === "organizador" || role === "admin";
