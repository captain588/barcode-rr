
ALTER TABLE public.application_settings ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
CREATE UNIQUE INDEX IF NOT EXISTS application_settings_user_id_key ON public.application_settings(user_id) WHERE user_id IS NOT NULL;

DROP POLICY IF EXISTS "Admins update settings" ON public.application_settings;
DROP POLICY IF EXISTS "Admins insert settings" ON public.application_settings;
DROP POLICY IF EXISTS "Authenticated read settings" ON public.application_settings;

CREATE POLICY "Users read own settings" ON public.application_settings FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users insert own settings" ON public.application_settings FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own settings" ON public.application_settings FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own settings" ON public.application_settings FOR DELETE TO authenticated USING (auth.uid() = user_id);
