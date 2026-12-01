type Preparation = { estado_montaje?: string | null; falta_equipo?: string | null };

export function preparationStatus(reservation: Preparation) {
  if (reservation.estado_montaje === "FALTA_EQUIPO") {
    return { label: "Equipos faltantes", detail: reservation.falta_equipo?.trim() || "Sin detalle registrado", tone: "missing" as const };
  }
  if (reservation.estado_montaje === "LISTO") {
    return { label: "Montaje listo", detail: "Preparación completada", tone: "ready" as const };
  }
  return {
    label: reservation.estado_montaje === "EN_MONTAJE" ? "En montaje" : "Montaje pendiente",
    detail: "Preparación sin completar", tone: "pending" as const,
  };
}