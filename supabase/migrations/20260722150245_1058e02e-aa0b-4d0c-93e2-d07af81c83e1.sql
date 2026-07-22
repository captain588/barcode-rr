
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE TABLE public.products (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  product_code TEXT NOT NULL,
  barcode TEXT NOT NULL,
  model_name TEXT NOT NULL,
  model_number TEXT,
  brand TEXT,
  category TEXT NOT NULL,
  color TEXT,
  size TEXT,
  mrp NUMERIC(12,2) NOT NULL DEFAULT 0,
  selling_price NUMERIC(12,2),
  cost_price NUMERIC(12,2),
  hsn_code TEXT,
  weight NUMERIC(12,3),
  country_of_origin TEXT DEFAULT 'India',
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT products_code_unique_per_user UNIQUE (user_id, product_code),
  CONSTRAINT products_barcode_unique_per_user UNIQUE (user_id, barcode)
);

CREATE INDEX idx_products_user ON public.products(user_id);
CREATE INDEX idx_products_category ON public.products(user_id, category);
CREATE INDEX idx_products_brand ON public.products(user_id, brand);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.products TO authenticated;
GRANT ALL ON public.products TO service_role;

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own products" ON public.products
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users insert own products" ON public.products
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own products" ON public.products
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own products" ON public.products
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE TRIGGER update_products_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Product code generator: PRD-000001 (per user, based on existing count)
CREATE OR REPLACE FUNCTION public.next_product_code(_user_id UUID)
RETURNS TEXT LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  next_num INT;
BEGIN
  SELECT COALESCE(MAX(NULLIF(regexp_replace(product_code, '\D', '', 'g'), '')::INT), 0) + 1
  INTO next_num
  FROM public.products
  WHERE user_id = _user_id AND product_code ~ '^PRD-\d+$';
  RETURN 'PRD-' || LPAD(next_num::TEXT, 6, '0');
END; $$;

GRANT EXECUTE ON FUNCTION public.next_product_code(UUID) TO authenticated;
