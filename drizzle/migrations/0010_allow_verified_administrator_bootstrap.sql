CREATE OR REPLACE FUNCTION public.proteger_estado_cuenta()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF NEW.estado_cuenta IS DISTINCT FROM OLD.estado_cuenta
  AND NOT public.has_role(auth.uid(), 'ADMINISTRADOR_REVISOR')
  AND NOT (NEW.estado_cuenta = 'VERIFICADA' AND public.has_role(NEW.id, 'ADMINISTRADOR_REVISOR')) THEN
  RAISE EXCEPTION 'Solo el administrador puede verificar cuentas';
 END IF;
 RETURN NEW;
END $$;