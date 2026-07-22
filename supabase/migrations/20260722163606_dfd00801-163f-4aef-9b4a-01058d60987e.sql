CREATE TABLE public.print_profiles (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  template_id UUID REFERENCES public.label_templates(id) ON DELETE SET NULL,
  label_sheet_id TEXT,
  default_printer TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, product_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.print_profiles TO authenticated;
GRANT ALL ON public.print_profiles TO service_role;

ALTER TABLE public.print_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own print profiles" ON public.print_profiles
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users insert own print profiles" ON public.print_profiles
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own print profiles" ON public.print_profiles
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own print profiles" ON public.print_profiles
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE INDEX idx_print_profiles_user ON public.print_profiles(user_id);
CREATE INDEX idx_print_profiles_product ON public.print_profiles(user_id, product_id);

CREATE TRIGGER update_print_profiles_updated_at
  BEFORE UPDATE ON public.print_profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();