DROP POLICY IF EXISTS "ai_providers_read" ON public.ai_providers;
REVOKE SELECT ON public.ai_providers FROM anon, authenticated;
GRANT ALL ON public.ai_providers TO service_role;