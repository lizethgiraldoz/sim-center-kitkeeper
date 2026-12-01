CREATE OR REPLACE FUNCTION public.habilitar_administrador(_user_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'ADMINISTRADOR_REVISOR') THEN RAISE EXCEPTION 'Solo un administrador puede habilitar administradores'; END IF;
 PERFORM 1 FROM public.profiles WHERE id = _user_id AND estado_cuenta = 'VERIFICADA' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'La cuenta debe estar registrada y verificada'; END IF;
 INSERT INTO public.user_roles(user_id,role) VALUES (_user_id,'ADMINISTRADOR_REVISOR') ON CONFLICT (user_id,role) DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION public.habilitar_administrador(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.habilitar_administrador(uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.proteger_montaje_asistencia()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 IF TG_OP = 'UPDATE' AND OLD.asistencia = 'ASISTIO' AND NEW.estado_montaje IS DISTINCT FROM OLD.estado_montaje THEN
  RAISE EXCEPTION 'No se puede cambiar el montaje después de registrar asistencia';
 END IF;
 IF NEW.asistencia = 'ASISTIO' AND NOT NEW.leaves_faculty THEN NEW.estado_montaje := 'LISTO'; NEW.falta_equipo := NULL; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER trg_proteger_montaje_asistencia BEFORE INSERT OR UPDATE ON public.reservations FOR EACH ROW EXECUTE FUNCTION public.proteger_montaje_asistencia();
CREATE OR REPLACE FUNCTION public.crear_reservas_recurrentes(_f jsonb, _semanas integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE i int; ids jsonb := '[]'::jsonb; errores text[] := '{}'; f jsonb; s timestamptz; e timestamptz; resultado jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Debe iniciar sesión'; END IF;
 IF _semanas IS NULL OR _semanas < 1 OR _semanas > 16 THEN RAISE EXCEPTION 'El número de semanas debe estar entre 1 y 16'; END IF;
 FOR i IN 0.._semanas - 1 LOOP
  s := (_f->>'starts_at')::timestamptz + i * interval '7 days'; e := (_f->>'ends_at')::timestamptz + i * interval '7 days';
  f := jsonb_set(jsonb_set(_f,'{starts_at}',to_jsonb(s)),'{ends_at}',to_jsonb(e));
  BEGIN
   resultado := public.crear_solicitud_formulario(f); ids := ids || jsonb_build_array(resultado->>'id');
  EXCEPTION WHEN OTHERS THEN errores := errores || (to_char(s AT TIME ZONE 'America/Bogota','YYYY-MM-DD') || ': ' || SQLERRM);
  END;
 END LOOP;
 RETURN jsonb_build_object('creadas',jsonb_array_length(ids),'ids',ids,'errores',to_jsonb(errores));
END $$;