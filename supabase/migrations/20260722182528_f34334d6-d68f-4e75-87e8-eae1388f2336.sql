
CREATE TABLE public.printers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  is_default boolean NOT NULL DEFAULT false,
  paper_size text,
  status text NOT NULL DEFAULT 'online',
  h_offset_mm numeric NOT NULL DEFAULT 0,
  v_offset_mm numeric NOT NULL DEFAULT 0,
  scale numeric NOT NULL DEFAULT 1,
  paper_source text,
  quality text NOT NULL DEFAULT 'normal',
  copies integer NOT NULL DEFAULT 1,
  calibrated boolean NOT NULL DEFAULT false,
  calibrated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.printers TO authenticated;
GRANT ALL ON public.printers TO service_role;

ALTER TABLE public.printers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own printers"
  ON public.printers FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE UNIQUE INDEX printers_one_default_per_user
  ON public.printers (user_id) WHERE is_default;

CREATE TRIGGER update_printers_updated_at
  BEFORE UPDATE ON public.printers
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
