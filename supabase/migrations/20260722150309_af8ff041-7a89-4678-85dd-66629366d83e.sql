
CREATE OR REPLACE FUNCTION public.next_product_code(_user_id UUID)
RETURNS TEXT LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = public AS $$
DECLARE
  next_num INT;
BEGIN
  SELECT COALESCE(MAX(NULLIF(regexp_replace(product_code, '\D', '', 'g'), '')::INT), 0) + 1
  INTO next_num
  FROM public.products
  WHERE user_id = _user_id AND product_code ~ '^PRD-\d+$';
  RETURN 'PRD-' || LPAD(next_num::TEXT, 6, '0');
END; $$;
