
CREATE TABLE public.print_alignment_profiles (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  printer_id UUID NOT NULL REFERENCES public.printers(id) ON DELETE CASCADE,
  sheet_id UUID NOT NULL REFERENCES public.label_sheets(id) ON DELETE CASCADE,
  "row" INTEGER NOT NULL,
  "column" INTEGER NOT NULL,
  x_offset_mm NUMERIC(8,3) NOT NULL DEFAULT 0,
  y_offset_mm NUMERIC(8,3) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, printer_id, sheet_id, "row", "column")
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.print_alignment_profiles TO authenticated;
GRANT ALL ON public.print_alignment_profiles TO service_role;

ALTER TABLE public.print_alignment_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own alignment profiles"
  ON public.print_alignment_profiles
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE INDEX print_alignment_profiles_lookup_idx
  ON public.print_alignment_profiles (user_id, printer_id, sheet_id);

CREATE TRIGGER update_print_alignment_profiles_updated_at
  BEFORE UPDATE ON public.print_alignment_profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
