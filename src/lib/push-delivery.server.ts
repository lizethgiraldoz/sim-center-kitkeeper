type PushNotice = { title: string; body: string; path: string };

export async function deliverPush(tokens: string[], notice: PushNotice) {
  const apiKey = process.env["LOVABLE_API_KEY"];
  const connectionKey = process.env["FIREBASE_MESSAGING_API_KEY"];
  if (!apiKey || !connectionKey) throw new Error("El servicio de notificaciones no está configurado.");
  const stale: string[] = [];
  let sent = 0;
  let failed = 0;
  for (const token of new Set(tokens)) {
    try {
      let response: Response | undefined;
      for (let attempt = 0; attempt < 2; attempt++) {
        response = await fetch("https://connector-gateway.lovable.dev/firebase_messaging/v1/projects/_/messages:send", {
          method: "POST",
          headers: { Authorization: `Bearer ${apiKey}`, "X-Connection-Api-Key": connectionKey, "Content-Type": "application/json" },
          body: JSON.stringify({ message: {
            token, notification: { title: notice.title, body: notice.body }, data: { path: notice.path },
            webpush: { headers: { Urgency: "high", TTL: "86400" }, notification: { icon: "/favicon.png", requireInteraction: true } },
          } }),
          signal: AbortSignal.timeout(15_000),
        });
        if (response.status !== 429 && response.status < 500) break;
        await response.text();
        if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 500));
      }
      if (response?.ok) { sent++; continue; }
      const text = await response?.text().catch(() => "") ?? "";
      if (text.includes("UNREGISTERED")) stale.push(token);
      console.error("No se pudo enviar una notificación", { status: response?.status });
      failed++;
    } catch {
      console.error("El servicio de notificaciones no respondió");
      failed++;
    }
  }
  return { sent, failed, stale };
}