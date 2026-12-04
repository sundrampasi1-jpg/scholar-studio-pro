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
          WHERE e.user_id = _user_id AND e.course_id = c.id AND e.status = 'suspended'
        )
      )
    )
  );
$function$;
DROP POLICY IF EXISTS "live read matching batch or general" ON public.live_classes;
CREATE POLICY "live read matching batch or general" ON public.live_classes FOR SELECT TO authenticated USING (
  is_staff(auth.uid()) OR ((batch_id IS NULL) AND ((course_id IS NULL) OR has_active_course_access(auth.uid(), course_id)))
  OR EXISTS (SELECT 1 FROM enrollments e JOIN batches b ON b.id = e.batch_id WHERE e.user_id = auth.uid() AND e.batch_id = live_classes.batch_id AND e.status = 'active' AND e.expires_at > now() AND (b.end_date IS NULL OR b.end_date >= current_date))
);