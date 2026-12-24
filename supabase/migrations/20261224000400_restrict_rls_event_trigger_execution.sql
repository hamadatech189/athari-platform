-- The event trigger executes internally during DDL; it is not a public RPC.
-- Keep its SECURITY DEFINER privileges inaccessible to web API roles.
REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;
