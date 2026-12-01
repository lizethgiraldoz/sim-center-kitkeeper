import { describe, expect, it } from "vitest";
import { canEditMontage, canRecordAttendance, canTeacherCancel } from "@/lib/date-rules";

describe("date-rules", () => {
  const now = Date.parse("2026-12-01T15:00:00Z");

  it("impide registrar asistencia antes de la hora de inicio", () => {
    expect(canRecordAttendance("2026-12-01T15:01:00Z", now)).toBe(false);
    expect(canRecordAttendance("2026-12-01T15:00:00Z", now)).toBe(true);
    expect(canRecordAttendance("2026-12-01T13:00:00Z", now)).toBe(true);
  });

  it("bloquea el montaje después de finalizada la práctica o con asistencia registrada", () => {
    expect(canEditMontage({ ends_at: "2026-12-01T16:00:00Z", asistencia: null }, now).allowed).toBe(true);
    expect(canEditMontage({ ends_at: "2026-12-01T14:59:00Z", asistencia: null }, now)).toEqual({
      allowed: false,
      reason: "Práctica finalizada · montaje cerrado",
    });
    expect(canEditMontage({ ends_at: "2026-12-01T16:00:00Z", asistencia: "ASISTIO" }, now)).toEqual({
      allowed: false,
      reason: "Asistencia registrada · montaje cerrado",
    });
  });

  it("impide a docentes cancelar una reserva que ya inició o con asistencia", () => {
    expect(canTeacherCancel({ starts_at: "2026-12-01T16:00:00Z", status: "APROBADA", asistencia: null }, now)).toBe(true);
    expect(canTeacherCancel({ starts_at: "2026-12-01T15:00:00Z", status: "APROBADA", asistencia: null }, now)).toBe(false);
    expect(canTeacherCancel({ starts_at: "2026-12-01T16:00:00Z", status: "APROBADA", asistencia: "ASISTIO" }, now)).toBe(false);
  });
});