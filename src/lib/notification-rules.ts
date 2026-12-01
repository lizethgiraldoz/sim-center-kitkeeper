export type Recipient = { userId: string; path: string };

export function reservationRecipients(teacherId: string, actorId: string, adminIds: string[], external: boolean): Recipient[] {
  const ids = new Set([...adminIds, teacherId]);
  ids.delete(actorId);
  return [...ids].map((userId) => ({
    userId,
    path: adminIds.includes(userId) ? (external ? "/prestamos-externos" : "/solicitudes") : "/mis-solicitudes",
  }));
}

export function needsSetupReminder(r: { status: string; leaves_faculty: boolean; asistencia: string | null; estado_montaje: string; starts_at: string }, now: number): boolean {
  const remaining = Date.parse(r.starts_at) - now;
  return r.status === "APROBADA" && !r.leaves_faculty && r.asistencia !== "ASISTIO" && r.estado_montaje !== "LISTO" && remaining > 0 && remaining <= 2 * 60 * 60_000;
}