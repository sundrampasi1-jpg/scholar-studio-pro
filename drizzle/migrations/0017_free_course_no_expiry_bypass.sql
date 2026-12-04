CREATE OR REPLACE FUNCTION public.has_active_course_access(_user_id uuid, _course_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.courses c WHERE c.id = _course_id AND (
      EXISTS (
        SELECT 1 FROM public.enrollments e
        LEFT JOIN public.batches b ON b.id = e.batch_id
        WHERE e.user_id = _user_id AND e.course_id = c.id
          AND e.status = 'active' AND e.expires_at IS NOT NULL AND e.expires_at > now()
          AND (b.id IS NULL OR b.end_date IS NULL OR b.end_date >= current_date)
      )
      OR (
        (c.is_free = true OR c.price = 0)
        AND NOT EXISTS (
          SELECT 1 FROM public.enrollments e
          LEFT JOIN public.batches b ON b.id = e.batch_id
          WHERE e.user_id = _user_id AND e.course_id = c.id AND (
            e.status = 'suspended'
            OR (e.expires_at IS NOT NULL AND e.expires_at <= now())
            OR (b.end_date IS NOT NULL AND b.end_date < current_date)
          )
        )
      )
    )
  );
$function$;