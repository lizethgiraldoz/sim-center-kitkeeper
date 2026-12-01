import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SoloAdmin, Titulo } from "@/components/SoloAdmin";
import { Seguimiento } from "@/components/Seguimiento";
import { RESERVA_SELECT, fmt, hora, type Row } from "@/lib/app-data";

export const Route = createFileRoute("/_authenticated/montaje")({
  head: () => ({ meta: [
    { title: "Avance del montaje · Laboratorio de Simulación UdeA" },
    { name: "description", content: "Estado de preparación y equipos faltantes de las prácticas del Laboratorio de Simulación UdeA." },
    { property: "og:title", content: "Avance del montaje · Laboratorio de Simulación UdeA" },
    { property: "og:description", content: "Preparación de espacios y seguimiento de equipos faltantes." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: () => <SoloAdmin><Page /></SoloAdmin>,
});

function Page() {
  const [tab, setTab] = useState("MONTAJE");
  const q = useQuery({
    queryKey: ["reservas", "montaje"],
    queryFn: async () => {
      const { data, error } = await supabase.from("reservations").select(RESERVA_SELECT)
        .eq("leaves_faculty", false).in("status", ["APROBADA", "EN_CURSO"])
        .order("starts_at").limit(500);
      if (error) throw error;
      return (data ?? []) as Row[];
    },
  });
  const rows = (q.data ?? []).filter((r) => tab === "MONTAJE" || r.estado_montaje === "FALTA_EQUIPO");
  return <div>
    <Titulo t="Avance del montaje" d="Preparación de las prácticas aprobadas" />
    <Tabs value={tab} onValueChange={setTab} className="mb-4"><TabsList>
      <TabsTrigger value="MONTAJE">Montajes</TabsTrigger><TabsTrigger value="FALTANTES">Equipos faltantes</TabsTrigger>
    </TabsList></Tabs>
    {q.isPending && <p className="text-muted-foreground">Cargando montajes…</p>}
    {q.isError && <p className="text-destructive">No se pudieron cargar los montajes.</p>}
    {!q.isPending && !rows.length && <p className="text-muted-foreground">No hay montajes en este apartado.</p>}
    <div className="space-y-3">{rows.map((r) => <Card key={r.id}><CardContent className="p-4">
      <strong>{r.activities?.name ?? "Práctica"}</strong>
      <p className="text-sm text-muted-foreground">{r.spaces?.name ?? "Sin espacio"} · {fmt(r.starts_at)} – {hora(r.ends_at)} · {r.docente_responsable_nombre ?? r.solicitante_nombre ?? "—"}</p>
      <Seguimiento panel="montaje" r={r} onChanged={() => void q.refetch()} />
    </CardContent></Card>)}</div>
  </div>;
}