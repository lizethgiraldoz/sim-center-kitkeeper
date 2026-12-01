import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { reservationRecipients } from "@/lib/notification-rules";

type NotifyInput = { reservationId: string; title: string; body: string };

// All other administrators and the owner receive changes, never the actor.
export const notifyReservationPush = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: NotifyInput) => z.object({ reservationId: z.string().uuid(), title: z.string().min(1).max(120), body: z.string().min(1).max(300) }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: r, error } = await context.supabase.from("reservations").select("id, teacher_id, leaves_faculty").eq("id", data.reservationId).maybeSingle();
    if (error || !r) throw new Error("Reserva no encontrada");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { deliverPush } = await import("@/lib/push-delivery.server");
    const { data: admins, error: adminError } = await supabaseAdmin.from("user_roles").select("user_id").eq("role", "ADMINISTRADOR_REVISOR");
    if (adminError) throw new Error("No se pudieron consultar los destinatarios");
    const recipients = reservationRecipients(r.teacher_id, context.userId, (admins ?? []).map((a) => a.user_id), r.leaves_faculty);
    if (!recipients.length) return { sent: 0, devices: 0 };
    const { data: tokens, error: tokenError } = await supabaseAdmin.from("push_tokens").select("user_id, token").in("user_id", recipients.map((p) => p.userId));
    if (tokenError) throw new Error("No se pudieron consultar los dispositivos");
    let sent = 0;
    let failed = 0;
    for (const path of new Set(recipients.map((p) => p.path))) {
      const ids = new Set(recipients.filter((p) => p.path === path).map((p) => p.userId));
      const result = await deliverPush((tokens ?? []).filter((t) => ids.has(t.user_id)).map((t) => t.token), { title: data.title, body: data.body, path });
      sent += result.sent; failed += result.failed;
      if (result.stale.length) await supabaseAdmin.from("push_tokens").delete().in("token", result.stale);
    }
    if (failed) throw new Error("No se pudo enviar el aviso a todos los dispositivos");
    return { sent, devices: tokens?.length ?? 0 };
  });

export const sendTestPush = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: tokens, error } = await context.supabase.from("push_tokens").select("token").eq("user_id", context.userId);
    if (error) throw new Error("No se pudieron consultar los dispositivos");
    const { deliverPush } = await import("@/lib/push-delivery.server");
    const result = await deliverPush((tokens ?? []).map((t) => t.token), { title: "Notificaciones activadas", body: "Así se verán los avisos del Laboratorio de Simulación.", path: "/mis-solicitudes" });
    if (result.stale.length) await context.supabase.from("push_tokens").delete().in("token", result.stale);
    return { sent: result.sent, failed: result.failed, devices: tokens?.length ?? 0 };
  });
