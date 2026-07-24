
CREATE TABLE public.printer_compensation_profiles (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  h_offset_mm NUMERIC(6,3) NOT NULL DEFAULT 0,
  v_offset_mm NUMERIC(6,3) NOT NULL DEFAULT 0,
  is_default BOOLEAN NOT NULL DEFAULT false,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.printer_compensation_profiles TO authenticated;
GRANT ALL ON public.printer_compensation_profiles TO service_role;
ALTER TABLE public.printer_compensation_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own compensation profiles"
  ON public.printer_compensation_profiles FOR ALL
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER trg_printer_compensation_profiles_updated
  BEFORE UPDATE ON public.printer_compensation_profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX printer_compensation_profiles_user_idx
  ON public.printer_compensation_profiles(user_id);
CREATE UNIQUE INDEX printer_compensation_profiles_one_default_per_user
  ON public.printer_compensation_profiles(user_id) WHERE is_default;
