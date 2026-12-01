import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SoloAdmin, Titulo } from "@/components/SoloAdmin";
import { fmt, type Row } from "@/lib/app-data";

export const Route = createFileRoute("/_authenticated/docentes")({
  head: () => ({ meta: [
    { title: "Cuentas y administradores · Laboratorio de Simulación UdeA" },
    { name: "description", content: "Verificación de docentes y autorización segura de nuevos administradores." },
    { property: "og:title", content: "Cuentas y administradores · Laboratorio de Simulación UdeA" },
    { property: "og:description", content: "Verificación de docentes y autorización segura de nuevos administradores." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: () => <SoloAdmin><Page /></SoloAdmin>,
});

const ETQ: Record<string, string> = { PENDIENTE: "bg-warning text-warning-foreground", VERIFICADA: "bg-success text-success-foreground", RECHAZADA: "bg-destructive text-destructive-foreground" };

function Page() {
  const [target, setTarget] = useState<Row | null>(null);
  const [busy, setBusy] = useState(false);
  const roles = useQuery({ queryKey: ["roles-administradores"], queryFn: async () => {
    const { data, error } = await supabase.from("user_roles").select("user_id").eq("role", "ADMINISTRADOR_REVISOR");
    if (error) throw error;
    return new Set((data ?? []).map((r) => r.user_id));
  } });
  const promote = async () => {
    if (!target || busy) return;
    setBusy(true);
    const { error } = await supabase.rpc("habilitar_administrador", { _user_id: target.id });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Administrador habilitado"); setTarget(null); void roles.refetch();
  };
  const q = useQuery({
    queryKey: ["docentes"],
    queryFn: async () => (await supabase.from("profiles").select("*").order("created_at", { ascending: false })).data ?? [],
  });
  const set = async (id: string, estado: string) => {
    const { error } = await supabase.rpc("verificar_docente", { _id: id, _estado: estado });
    if (error) toast.error(error.message); else { toast.success("Cuenta actualizada"); q.refetch(); }
  };
  const rows = [...(q.data ?? [])].sort((a: Row, b: Row) => Number(b.estado_cuenta === "PENDIENTE") - Number(a.estado_cuenta === "PENDIENTE"));
  return (
    <div className="max-w-4xl">
      <Titulo t="Cuentas y administradores" d="Verificación de docentes y autorización de administradores" />
      <div className="space-y-2">
        {rows.length === 0 && <p className="text-sm text-muted-foreground">No hay cuentas registradas.</p>}
        {rows.map((p: Row) => (
          <Card key={p.id}><CardContent className="p-3 flex flex-wrap items-center gap-3">
            <div className="flex-1 min-w-48">
              <p className="font-semibold">{p.full_name || p.email}</p>
              <p className="text-xs text-muted-foreground">{p.email} · registrado {fmt(p.created_at)}</p>
            </div>
            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${ETQ[p.estado_cuenta] ?? ""}`}>{p.estado_cuenta}</span>
            {roles.data?.has(p.id) ? <span className="text-xs font-semibold text-primary">Administrador revisor</span> : p.estado_cuenta === "VERIFICADA" && <Button size="sm" variant="outline" disabled={!roles.data} onClick={() => setTarget(p)}>Habilitar administrador</Button>}
            {p.estado_cuenta !== "VERIFICADA" && <Button size="sm" onClick={() => set(p.id, "VERIFICADA")}>Aprobar</Button>}
            {p.estado_cuenta !== "RECHAZADA" && <Button size="sm" variant="destructive" onClick={() => set(p.id, "RECHAZADA")}>Rechazar</Button>}
          </CardContent></Card>
        ))}
      </div>
      <Dialog open={!!target} onOpenChange={(open) => !open && !busy && setTarget(null)}><DialogContent>
        <DialogHeader><DialogTitle>¿Habilitar como administrador?</DialogTitle></DialogHeader>
        <p>{target?.full_name || target?.email}</p>
        <p className="text-sm text-muted-foreground">Podrá aprobar reservas, gestionar inventario, consultar asistencias y habilitar otros administradores.</p>
        <DialogFooter><Button variant="outline" disabled={busy} onClick={() => setTarget(null)}>Cancelar</Button><Button disabled={busy} onClick={promote}>{busy ? "Guardando…" : "Confirmar autorización"}</Button></DialogFooter>
      </DialogContent></Dialog>
    </div>
  );
}
