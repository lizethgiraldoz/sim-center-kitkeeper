import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Temporary, authenticated account operation for the explicitly requested reset.
export const resetTestAccounts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: allowed, error } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "ADMINISTRADOR_REVISOR" });
    if (error || !allowed) throw new Error("Solo administradores pueden realizar la limpieza");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { count, error: countError } = await supabaseAdmin.from("reservations").select("id", { count: "exact", head: true });
    if (countError || count !== 0) throw new Error("Primero deben eliminarse los registros de pruebas");
    const ids = ["bbed47ea-03e5-4834-b4fa-f9bbb8cbbef9", "a770b6a2-e807-48ea-8577-425f6d9ddc49", "cf66366d-16e4-4142-a8cb-6730a7a587ac", "cc0b0e60-99d8-4531-839c-fa01824dd7bb", "1e49fac8-0c8e-40c2-910b-dc413026abf2", "687002e5-0355-4f93-be6d-f96f4b5dbef4"];
    // Disabled demonstration identity; no usable credentials are exposed or saved.
    const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email: "docente.simulado@example.invalid", password: crypto.randomUUID() + crypto.randomUUID(),
      email_confirm: true, ban_duration: "876000h", user_metadata: { full_name: "Docente simulado · Casos de demostración" },
    });
    if (createError || !created.user) throw new Error("No se pudo crear la identidad de demostración");
    let deleted = 0;
    // Delete the caller last so the operation cannot lock itself out mid-flight.
    for (const id of ids.filter((id) => id !== context.userId).concat(context.userId)) {
      const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(id);
      if (deleteError) throw new Error(`La limpieza se detuvo después de eliminar ${deleted} cuentas`);
      deleted++;
    }
    return { deleted, demonstrationUserId: created.user.id };
  });