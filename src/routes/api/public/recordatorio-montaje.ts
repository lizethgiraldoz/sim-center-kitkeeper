import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
import { needsSetupReminder } from "@/lib/notification-rules";

export const Route = createFileRoute("/api/public/recordatorio-montaje")({
  server: { handlers: { POST: async ({ request }) => {
    const denied = await authenticateCronRequest(request);
    if (denied) return denied;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { deliverPush } = await import("@/lib/push-delivery.server");
    const now = Date.now();
    const { data: rows, error } = await supabaseAdmin.from("reservations")
      .select("id, teacher_id, starts_at, status, leaves_faculty, asistencia, estado_montaje, activities(name), spaces(name)")
      .eq("status", "APROBADA").eq("leaves_faculty", false).neq("estado_montaje", "LISTO")
      .gt("starts_at", new Date(now).toISOString()).lte("starts_at", new Date(now + 2 * 60 * 60_000).toISOString());
    if (error) return Response.json({ error: "No se pudieron consultar los montajes" }, { status: 500 });
    const reservas = (rows ?? []).filter((r) => needsSetupReminder(r, now));
    if (!reservas.length) return Response.json({ sent: 0 });
    const { data: admins, error: adminError } = await supabaseAdmin.from("user_roles").select("user_id").eq("role", "ADMINISTRADOR_REVISOR");
    if (adminError) return Response.json({ error: "No se pudieron consultar los destinatarios" }, { status: 500 });
    const adminIds = new Set((admins ?? []).map((a) => a.user_id));
    const ids = [...new Set([...adminIds, ...reservas.map((r) => r.teacher_id)])];
    const { data: tokens, error: tokenError } = await supabaseAdmin.from("push_tokens").select("user_id, token").in("user_id", ids);
    if (tokenError) return Response.json({ error: "No se pudieron consultar los dispositivos" }, { status: 500 });
    let sent = 0;
    let failed = 0;
    for (const r of reservas) {
      const kind = `MONTAJE_RECORDADO:${r.starts_at}`;
      const { data: marker, error: markerError } = await supabaseAdmin.from("alerts").select("id").eq("reservation_id", r.id).eq("kind", kind).limit(1);
      if (markerError) return Response.json({ error: "No se pudo comprobar el recordatorio previo" }, { status: 500 });
      if (marker?.length) continue;
      const hora = new Date(r.starts_at).toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit", timeZone: "America/Bogota" });
      const body = `${r.activities?.name ?? "Práctica"} ${r.spaces?.name ? `en ${r.spaces.name} ` : ""}inicia a las ${hora} y el montaje aún no está listo.`;
      let delivered = 0;
      let errors = 0;
      for (const path of ["/montaje", "/mis-solicitudes"]) {
        const selected = (tokens ?? []).filter((t) => path === "/montaje" ? adminIds.has(t.user_id) : t.user_id === r.teacher_id && !adminIds.has(t.user_id));
        const result = await deliverPush(selected.map((t) => t.token), { title: "Montaje pendiente", body, path });
        delivered += result.sent; errors += result.failed;
        if (result.stale.length) await supabaseAdmin.from("push_tokens").delete().in("token", result.stale);
      }
      sent += delivered; failed += errors;
      if (delivered && !errors) {
        const { error: saveError } = await supabaseAdmin.from("alerts").insert({ user_id: r.teacher_id, reservation_id: r.id, kind, message: body });
        if (saveError) return Response.json({ error: "El aviso se envió pero no se pudo guardar el recordatorio" }, { status: 500 });
      }
    }
    return Response.json({ sent, failed }, { status: failed ? 502 : 200 });
  } } },
});
