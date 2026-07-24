
DROP TABLE IF EXISTS public.print_alignment_profiles CASCADE;

CREATE TABLE public.alignment_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  printer_id UUID NOT NULL REFERENCES public.printers(id) ON DELETE CASCADE,
  sheet_id UUID NOT NULL REFERENCES public.label_sheets(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  is_default BOOLEAN NOT NULL DEFAULT false,
  sheet_x_mm NUMERIC NOT NULL DEFAULT 0,
  sheet_y_mm NUMERIC NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, printer_id, sheet_id, name)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.alignment_profiles TO authenticated;
GRANT ALL ON public.alignment_profiles TO service_role;
ALTER TABLE public.alignment_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own alignment profiles"
  ON public.alignment_profiles FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER trg_alignment_profiles_updated
  BEFORE UPDATE ON public.alignment_profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE UNIQUE INDEX alignment_profiles_default_unique
  ON public.alignment_profiles (user_id, printer_id, sheet_id)
  WHERE is_default;

CREATE TABLE public.alignment_offsets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES public.alignment_profiles(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  scope TEXT NOT NULL CHECK (scope IN ('row','column','label')),
  row_idx INT,
  col_idx INT,
  x_mm NUMERIC NOT NULL DEFAULT 0,
  y_mm NUMERIC NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (
    (scope = 'row' AND row_idx IS NOT NULL AND col_idx IS NULL) OR
    (scope = 'column' AND col_idx IS NOT NULL AND row_idx IS NULL) OR
    (scope = 'label' AND row_idx IS NOT NULL AND col_idx IS NOT NULL)
  ),
  UNIQUE (profile_id, scope, row_idx, col_idx)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.alignment_offsets TO authenticated;
GRANT ALL ON public.alignment_offsets TO service_role;
ALTER TABLE public.alignment_offsets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own alignment offsets"
  ON public.alignment_offsets FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER trg_alignment_offsets_updated
  BEFORE UPDATE ON public.alignment_offsets
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
