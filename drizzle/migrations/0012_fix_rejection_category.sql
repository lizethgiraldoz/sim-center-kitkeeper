-- Migración segura: agrega columna tipada para causal de rechazo
-- manteniendo compatibilidad total con el texto "[Disponibilidad]" en rejection_reason.
ALTER TABLE public.reservations
  ADD COLUMN IF NOT EXISTS rejection_category text;
-- Backfill de rechazos históricos ya etiquetados con [Disponibilidad]
UPDATE public.reservations
SET rejection_category = 'DISPONIBILIDAD'
WHERE status = 'RECHAZADA'
  AND rejection_category IS NULL
  AND LOWER(COALESCE(rejection_reason, '')) LIKE '%[disponibilidad]%';
-- Índice ligero para acelerar /reportes
CREATE INDEX IF NOT EXISTS idx_reservations_rejection_category
  ON public.reservations (rejection_category)
  WHERE status = 'RECHAZADA';