-- Enforce configured batch/course expiry even when the underlying course is free.
-- Free catalog access remains available only when no expired or suspended
-- enrollment exists for this student/course.
CREATE OR REPLACE FUNCTION public.has_active_course_access(_user_id uuid, _course_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.courses c
    WHERE c.id = _course_id
      AND (
        EXISTS (
          SELECT 1
          FROM public.enrollments e
          WHERE e.user_id = _user_id
            AND e.course_id = c.id
            AND e.status = 'active'
            AND e.expires_at IS NOT NULL
            AND e.expires_at > now()
        )
        OR (
          (c.is_free = true OR c.price = 0)
          AND NOT EXISTS (
            SELECT 1
            FROM public.enrollments e
            WHERE e.user_id = _user_id
              AND e.course_id = c.id
              AND (
                e.status = 'suspended'
                OR (e.expires_at IS NOT NULL AND e.expires_at <= now())
              )
          )
        )
      )
  );
$$;

REVOKE ALL ON FUNCTION public.has_active_course_access(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_active_course_access(uuid, uuid) TO authenticated, service_role;
