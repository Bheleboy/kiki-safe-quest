-- Restrict app_settings reads to public keys.
-- Replaces the open "Authenticated can read settings" (USING true) SELECT policy.
-- Unchanged: RESTRICTIVE require_registered_session, "Admins can update settings",
-- table grants, all rows. Anon keeps no table policy (it reads through public_site_settings()).
--
-- To reverse:
--   DROP POLICY "Parents read public settings, admins read all" ON public.app_settings;
--   CREATE POLICY "Authenticated can read settings" ON public.app_settings
--     FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Authenticated can read settings" ON public.app_settings;

CREATE POLICY "Parents read public settings, admins read all" ON public.app_settings
  FOR SELECT
  TO authenticated
  USING (
    key IN ('paywall_enabled', 'gate_lessons', 'always_free_lessons', 'receipt_business_name')
    OR (SELECT public.is_admin((SELECT auth.uid())))
  );