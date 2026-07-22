
-- 1. label_sheets master
CREATE TABLE public.label_sheets (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  sheet_name TEXT NOT NULL,
  paper_size TEXT NOT NULL DEFAULT 'A4',
  paper_width_mm NUMERIC NOT NULL DEFAULT 210,
  paper_height_mm NUMERIC NOT NULL DEFAULT 297,
  rows INT NOT NULL DEFAULT 1,
  columns INT NOT NULL DEFAULT 1,
  label_width_mm NUMERIC NOT NULL DEFAULT 50,
  label_height_mm NUMERIC NOT NULL DEFAULT 25,
  h_gap_mm NUMERIC NOT NULL DEFAULT 0,
  v_gap_mm NUMERIC NOT NULL DEFAULT 0,
  left_margin_mm NUMERIC NOT NULL DEFAULT 5,
  top_margin_mm NUMERIC NOT NULL DEFAULT 10,
  dpi INT NOT NULL DEFAULT 300,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, sheet_name)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.label_sheets TO authenticated;
GRANT ALL ON public.label_sheets TO service_role;

ALTER TABLE public.label_sheets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own label sheets"
  ON public.label_sheets FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE TRIGGER update_label_sheets_updated_at
  BEFORE UPDATE ON public.label_sheets
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 2. Extend label_templates
ALTER TABLE public.label_templates
  ADD COLUMN IF NOT EXISTS label_sheet_id UUID REFERENCES public.label_sheets(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS allow_product_binding BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS default_product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS linked_brand TEXT,
  ADD COLUMN IF NOT EXISTS supported_categories TEXT[] NOT NULL DEFAULT '{}';

-- 3. Extend print_profiles
ALTER TABLE public.print_profiles
  ADD COLUMN IF NOT EXISTS default_copies INT NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS default_print_mode TEXT NOT NULL DEFAULT 'sheet';

-- 4. Seed a default sheet for existing users
INSERT INTO public.label_sheets
  (user_id, sheet_name, paper_size, paper_width_mm, paper_height_mm,
   rows, columns, label_width_mm, label_height_mm,
   h_gap_mm, v_gap_mm, left_margin_mm, top_margin_mm, dpi, status)
SELECT p.id, 'True Ally ST65 (A4 65 Labels)', 'A4', 210, 297,
       13, 5, 38.1, 21.2, 2.5, 0, 4.75, 10.7, 300, 'active'
FROM auth.users p
ON CONFLICT (user_id, sheet_name) DO NOTHING;
