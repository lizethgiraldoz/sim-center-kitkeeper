import { describe, expect, it } from "vitest";
import { preparationStatus } from "@/lib/preparation-status";

describe("Preparación visible en el tablero", () => {
  it("marca una sala con equipos faltantes y conserva su detalle", () => {
    expect(preparationStatus({ estado_montaje: "FALTA_EQUIPO", falta_equipo: "1 brazo de venopunción" })).toMatchObject({ tone: "missing", detail: "1 brazo de venopunción" });
  });
  it("marca montaje pendiente como preparación incompleta", () => {
    expect(preparationStatus({ estado_montaje: "PENDIENTE" }).tone).toBe("pending");
  });
  it("mantiene en montaje como preparación incompleta", () => {
    expect(preparationStatus({ estado_montaje: "EN_MONTAJE" }).tone).toBe("pending");
  });
  it("no muestra advertencia cuando el montaje está listo", () => {
    expect(preparationStatus({ estado_montaje: "LISTO" }).tone).toBe("ready");
  });
});