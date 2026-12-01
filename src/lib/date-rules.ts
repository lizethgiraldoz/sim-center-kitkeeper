export function canRecordAttendance(startsAt: string, now = Date.now()): boolean {
  const startMs = Date.parse(startsAt);
  return Number.isFinite(startMs) && now >= startMs;
}

export function canEditMontage(
  r: { ends_at: string; asistencia?: string | null; leaves_faculty?: boolean },
  now = Date.now(),
): { allowed: boolean; reason?: string } {
  if (r.leaves_faculty) return { allowed: true };
  if (r.asistencia === "ASISTIO" || r.asistencia === "NO_ASISTIO") {
    return { allowed: false, reason: "Asistencia registrada · montaje cerrado" };
  }
  const endMs = Date.parse(r.ends_at);
  if (Number.isFinite(endMs) && now > endMs) {
    return { allowed: false, reason: "Práctica finalizada · montaje cerrado" };
  }
  return { allowed: true };
}

export function canTeacherCancel(
  r: { starts_at: string; status: string; asistencia?: string | null },
  now = Date.now(),
): boolean {
  if (!["SOLICITADA", "APROBADA"].includes(r.status)) return false;
  if (r.asistencia) return false;
  const startMs = Date.parse(r.starts_at);
  return Number.isFinite(startMs) && now < startMs;
}