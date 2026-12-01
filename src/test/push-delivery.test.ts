import { afterEach, describe, expect, it, vi } from "vitest";
import { deliverPush } from "@/lib/push-delivery.server";

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });
const notice = { title: "Reserva aprobada", body: "Práctica aprobada", path: "/mis-solicitudes" };
function setup() {
  vi.stubEnv("LOVABLE_API_KEY", "test-project-key");
  vi.stubEnv("FIREBASE_MESSAGING_API_KEY", "test-connection-key");
  vi.spyOn(console, "error").mockImplementation(() => {});
}
describe("Envío push", () => {
  it("envía una sola vez por dispositivo con título y ruta correctos", async () => {
    setup(); const fetcher = vi.fn().mockResolvedValue(new Response("{}", { status: 200 })); vi.stubGlobal("fetch", fetcher);
    expect(await deliverPush(["device1", "device1"], notice)).toEqual({ sent: 1, failed: 0, stale: [] });
    expect(fetcher).toHaveBeenCalledTimes(1);
    const call = fetcher.mock.calls[0]; if (!call) throw new Error("No se llamó al servicio");
    const payload = JSON.parse(call[1].body as string);
    expect(payload.message.notification.title).toBe("Reserva aprobada");
    expect(payload.message.data.path).toBe("/mis-solicitudes");
  });
  it("retira solo dispositivos no registrados, no errores de permisos", async () => {
    setup(); vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(new Response('{"error":"UNREGISTERED"}', { status: 404 })).mockResolvedValueOnce(new Response('{"error":"PERMISSION_DENIED"}', { status: 403 })));
    expect(await deliverPush(["obsolete", "valid"], notice)).toEqual({ sent: 0, failed: 2, stale: ["obsolete"] });
  });
  it("reintenta un fallo temporal y confirma aceptación", async () => {
    setup(); const fetcher = vi.fn().mockResolvedValueOnce(new Response("busy", { status: 503 })).mockResolvedValueOnce(new Response("{}", { status: 200 })); vi.stubGlobal("fetch", fetcher);
    expect((await deliverPush(["device1"], notice)).sent).toBe(1); expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it("no informa éxito cuando falta configuración", async () => {
    vi.stubEnv("LOVABLE_API_KEY", ""); await expect(deliverPush(["device1"], notice)).rejects.toThrow("no está configurado");
  });
});