import { describe, expect, it } from "vitest";
import { needsSetupReminder, reservationRecipients } from "@/lib/notification-rules";

describe("Destinatarios de avisos", () => {
  it("notifica solicitudes nuevas a todos los administradores, no al docente emisor", () => {
    expect(reservationRecipients("docente", "docente", ["admin1", "admin2"], false)).toEqual([
      { userId: "admin1", path: "/solicitudes" }, { userId: "admin2", path: "/solicitudes" },
    ]);
  });
  it("notifica decisiones y montaje al docente y los otros administradores", () => {
    expect(reservationRecipients("docente", "admin1", ["admin1", "admin2"], false)).toEqual([
      { userId: "admin2", path: "/solicitudes" }, { userId: "docente", path: "/mis-solicitudes" },
    ]);
  });
  it("envía préstamos a su apartado sin duplicar destinatarios", () => {
    expect(reservationRecipients("admin1", "admin1", ["admin1", "admin2", "admin2"], true)).toEqual([
      { userId: "admin2", path: "/prestamos-externos" },
    ]);
  });
});

describe("Recordatorio de montaje", () => {
  const now = Date.parse("2026-12-02T12:00:00Z");
  const r = { status: "APROBADA", leaves_faculty: false, asistencia: null, estado_montaje: "PENDIENTE", starts_at: "2026-12-02T13:00:00Z" };
  it("avisa en las dos horas previas incluso cuando falta menos de una hora", () => {
    expect(needsSetupReminder({ ...r, starts_at: "2026-12-02T12:30:00Z" }, now)).toBe(true);
    expect(needsSetupReminder({ ...r, starts_at: "2026-12-02T14:00:00Z" }, now)).toBe(true);
    expect(needsSetupReminder({ ...r, starts_at: "2026-12-02T14:01:00Z" }, now)).toBe(false);
  });
  it("no avisa después de asistencia registrada", () => {
    expect(needsSetupReminder({ ...r, asistencia: "ASISTIO" }, now)).toBe(false);
  });
  it("excluye salidas externas", () => {
    expect(needsSetupReminder({ ...r, leaves_faculty: true }, now)).toBe(false);
  });
  it("excluye montajes listos, reservas canceladas y prácticas iniciadas", () => {
    expect(needsSetupReminder({ ...r, estado_montaje: "LISTO" }, now)).toBe(false);
    expect(needsSetupReminder({ ...r, status: "CANCELADA" }, now)).toBe(false);
    expect(needsSetupReminder({ ...r, starts_at: "2026-12-02T12:00:00Z" }, now)).toBe(false);
  });
});