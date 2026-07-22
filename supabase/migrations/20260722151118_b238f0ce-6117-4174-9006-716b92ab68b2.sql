
CREATE TABLE public.label_templates (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  template_code TEXT NOT NULL,
  template_name TEXT NOT NULL,
  description TEXT,
  linked_product_category TEXT,
  label_width_mm NUMERIC NOT NULL DEFAULT 50,
  label_height_mm NUMERIC NOT NULL DEFAULT 25,
  orientation TEXT NOT NULL DEFAULT 'landscape',
  status TEXT NOT NULL DEFAULT 'draft',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE (user_id, template_code)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.label_templates TO authenticated;
GRANT ALL ON public.label_templates TO service_role;

ALTER TABLE public.label_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own templates" ON public.label_templates
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users insert own templates" ON public.label_templates
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own templates" ON public.label_templates
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own templates" ON public.label_templates
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE TRIGGER update_label_templates_updated_at
  BEFORE UPDATE ON public.label_templates
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.next_template_code(_user_id UUID)
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
  next_num INT;
BEGIN
  SELECT COALESCE(MAX(NULLIF(regexp_replace(template_code, '\D', '', 'g'), '')::INT), 0) + 1
  INTO next_num
  FROM public.label_templates
  WHERE user_id = _user_id AND template_code ~ '^TPL-\d+$';
  RETURN 'TPL-' || LPAD(next_num::TEXT, 6, '0');
END; $$;
