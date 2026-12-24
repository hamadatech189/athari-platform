-- Scoped admin permissions: no user ID parameter; identity comes from the verified JWT.
CREATE OR REPLACE FUNCTION public.admin_my_permissions()
RETURNS text[]
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT CASE
    WHEN ur.role::text = 'OWNER' THEN ARRAY['*']::text[]
    ELSE COALESCE((
      SELECT array_agg(DISTINCT rp.permission_key ORDER BY rp.permission_key)
      FROM public.admin_role_permissions rp
      JOIN public.admin_roles ar ON ar.id = rp.role_id
      WHERE rp.role_id = ur.role_id AND ar.active IS TRUE
    ), ARRAY[]::text[])
  END
  FROM public.user_roles ur
  WHERE ur.user_id = (SELECT auth.uid())
    AND ur.active IS TRUE
    AND ur.role::text IN ('OWNER','PUBLISHER')
  LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.admin_my_permissions() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_my_permissions() TO authenticated;
