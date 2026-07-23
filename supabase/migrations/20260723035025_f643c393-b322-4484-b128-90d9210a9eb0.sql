
CREATE TABLE public.print_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  print_job_id TEXT NOT NULL,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  template_id UUID REFERENCES public.label_templates(id) ON DELETE SET NULL,
  label_sheet_id UUID REFERENCES public.label_sheets(id) ON DELETE SET NULL,
  printer_id UUID REFERENCES public.printers(id) ON DELETE SET NULL,
  printer_profile_id UUID REFERENCES public.print_profiles(id) ON DELETE SET NULL,
  printer_name TEXT,
  product_code TEXT,
  product_name TEXT,
  template_name TEXT,
  sheet_name TEXT,
  copies INTEGER NOT NULL DEFAULT 1,
  labels_per_product INTEGER NOT NULL DEFAULT 1,
  labels_printed INTEGER NOT NULL DEFAULT 0,
  pdf_reference TEXT,
  pdf_byte_size INTEGER,
  calibration_reference JSONB,
  print_settings JSONB,
  status TEXT NOT NULL DEFAULT 'completed',
  message TEXT,
  printed_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.print_history TO authenticated;
GRANT ALL ON public.print_history TO service_role;

ALTER TABLE public.print_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage their own print history"
  ON public.print_history FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE INDEX idx_print_history_user_created ON public.print_history(user_id, created_at DESC);
