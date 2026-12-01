"""Live checks run with an explicitly authorized, temporary admin session."""
import asyncio
from pathlib import Path
from playwright.async_api import async_playwright
from lovable_playwright_defaults import signed_in_context


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await signed_in_context(browser)
        page = await context.new_page()
        await page.goto("http://localhost:8080/montaje", wait_until="networkidle")
        assert await page.get_by_text("Administrador revisor", exact=True).count() == 1
        assert await page.get_by_role("button", name="Asistió", exact=True).count() == 0
        result = await page.evaluate('''async () => {
          const {supabase} = await import('/src/integrations/supabase/client.ts');
          const mounted = await supabase.rpc('actualizar_seguimiento', {_id:'20261201-0000-4000-8000-000000000004', _campo:'montaje', _valor:'PENDIENTE'});
          const invalid = await supabase.rpc('habilitar_administrador', {_user_id:'00000000-0000-0000-0000-000000000000'});
          const {data:r} = await supabase.from('reservations').select('estado_montaje,asistencia').eq('id','20261201-0000-4000-8000-000000000004').single();
          return {locked:!!mounted.error, invalidDenied:!!invalid.error, state:r};
        }''')
        assert result["locked"]
        assert result["invalidDenied"]
        assert result["state"] == {"estado_montaje": "LISTO", "asistencia": "ASISTIO"}
        await page.goto("http://localhost:8080/asistencia", wait_until="networkidle")
        assert await page.get_by_label("Estado del montaje").count() == 0
        await page.get_by_role("tab", name="Inasistencias (1)").click()
        assert await page.get_by_text("Inasistencia del docente", exact=True).count() == 1
        shots = Path("/tmp/browser/reservas")
        shots.mkdir(parents=True, exist_ok=True)
        await page.screenshot(path=str(shots / "inasistencias_final.png"))
        print("PASS: asistencia bloquea montaje; cuentas inexistentes no pueden ser administradoras; apartados separados e inasistencia visible.")
        await browser.close()


asyncio.run(main())