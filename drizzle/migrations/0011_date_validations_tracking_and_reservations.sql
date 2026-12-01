CREATE OR REPLACE FUNCTION public.proteger_montaje_asistencia()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  IF (TG_OP = 'INSERT' AND NEW.asistencia IS NOT NULL)
     OR (TG_OP = 'UPDATE' AND NEW.asistencia IS NOT NULL AND NEW.asistencia IS DISTINCT FROM OLD.asistencia) THEN
    IF now() < NEW.starts_at THEN
      RAISE EXCEPTION 'No se puede registrar la asistencia antes de que inicie la práctica';
    END IF;
  END IF;

  IF TG_OP = 'UPDATE' AND NOT NEW.leaves_faculty
     AND NEW.asistencia IS NOT DISTINCT FROM OLD.asistencia
     AND (NEW.estado_montaje IS DISTINCT FROM OLD.estado_montaje OR NEW.falta_equipo IS DISTINCT FROM OLD.falta_equipo) THEN
    IF OLD.asistencia IS NOT NULL THEN
      RAISE EXCEPTION 'No se puede cambiar el montaje después de registrar asistencia';
    END IF;
    IF now() > OLD.ends_at THEN
      RAISE EXCEPTION 'No se puede modificar el montaje después de finalizada la práctica';
    END IF;
  END IF;

  IF NEW.asistencia = 'ASISTIO' AND NOT NEW.leaves_faculty THEN
    NEW.estado_montaje := 'LISTO';
    NEW.falta_equipo := NULL;
  END IF;

  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.aprobar_reserva_con_espacio(_id uuid, _space_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE r public.reservations; cap integer;
BEGIN
  IF NOT public.has_role(auth.uid(),'ADMINISTRADOR_REVISOR') THEN RAISE EXCEPTION 'No autorizado'; END IF;
  SELECT * INTO r FROM public.reservations WHERE id = _id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Reserva no encontrada'; END IF;
  IF r.status <> 'SOLICITADA' THEN RAISE EXCEPTION 'Solo se aprueban reservas SOLICITADAS (actual: %)', r.status; END IF;
  IF _space_id IS NULL THEN RAISE EXCEPTION 'Debe asignar un espacio antes de aprobar'; END IF;
  IF (r.starts_at AT TIME ZONE 'America/Bogota')::date < (now() AT TIME ZONE 'America/Bogota')::date OR r.ends_at <= now() THEN
    RAISE EXCEPTION 'No se puede aprobar una reserva en una fecha u horario que ya pasó';
  END IF;
  SELECT capacity INTO cap FROM public.spaces WHERE id = _space_id;
  IF cap IS NULL THEN RAISE EXCEPTION 'Espacio no encontrado'; END IF;
  IF r.participants > cap THEN
    RAISE EXCEPTION 'Aforo insuficiente (Capacidad: % | Solicitados: %)', cap, r.participants;
  END IF;
  IF r.leaves_faculty AND NOT public.external_form_complete(_id) THEN
    RAISE EXCEPTION 'El formulario de salida externa está incompleto';
  END IF;
  IF EXISTS (SELECT 1 FROM public.reservations x WHERE x.space_id = _space_id AND x.id <> r.id
     AND x.status IN ('APROBADA','EN_CURSO')
     AND tstzrange(x.starts_at,x.ends_at,'[)') && tstzrange(r.starts_at,r.ends_at,'[)')) THEN
    RAISE EXCEPTION 'Cruce de horario: el espacio ya está reservado en ese rango';
  END IF;
  UPDATE public.reservations SET space_id = _space_id, status = 'APROBADA', reviewer_id = auth.uid() WHERE id = _id;
  PERFORM public.check_resource_conflicts(_id);
END $function$;

CREATE OR REPLACE FUNCTION public.cancelar_reserva_justificada(_id uuid, _justificacion text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE r public.reservations;
BEGIN
  IF length(trim(coalesce(_justificacion,''))) < 3 THEN RAISE EXCEPTION 'Debe escribir la justificación de la cancelación'; END IF;
  SELECT * INTO r FROM public.reservations WHERE id = _id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Reserva no encontrada'; END IF;
  IF r.status NOT IN ('SOLICITADA','APROBADA') THEN RAISE EXCEPTION 'No se puede cancelar esta reserva'; END IF;
  IF NOT (r.teacher_id = auth.uid() OR public.has_role(auth.uid(),'ADMINISTRADOR_REVISOR')) THEN
    RAISE EXCEPTION 'No autorizado para cancelar esta reserva';
  END IF;
  IF r.asistencia IS NOT NULL THEN
    RAISE EXCEPTION 'No se puede cancelar una reserva que ya tiene asistencia registrada';
  END IF;
  IF NOT public.has_role(auth.uid(),'ADMINISTRADOR_REVISOR') AND r.starts_at <= now() THEN
    RAISE EXCEPTION 'No se puede cancelar una reserva después de su hora de inicio';
  END IF;
  UPDATE public.reservations SET status = 'CANCELADA', justificacion_cancelacion = trim(_justificacion),
    cancelled_by = auth.uid(), cancelled_at = now()
  WHERE id = _id;
END $function$;