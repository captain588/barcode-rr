
CREATE TABLE public.template_objects (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  template_id UUID NOT NULL REFERENCES public.label_templates(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  object_type TEXT NOT NULL,
  x_mm NUMERIC NOT NULL DEFAULT 0,
  y_mm NUMERIC NOT NULL DEFAULT 0,
  width_mm NUMERIC NOT NULL DEFAULT 10,
  height_mm NUMERIC NOT NULL DEFAULT 10,
  rotation INTEGER NOT NULL DEFAULT 0,
  layer_order INTEGER NOT NULL DEFAULT 0,
  locked BOOLEAN NOT NULL DEFAULT false,
  visible BOOLEAN NOT NULL DEFAULT true,
  opacity NUMERIC NOT NULL DEFAULT 1,
  properties JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_template_objects_template ON public.template_objects(template_id, layer_order);
CREATE INDEX idx_template_objects_user ON public.template_objects(user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.template_objects TO authenticated;
GRANT ALL ON public.template_objects TO service_role;

ALTER TABLE public.template_objects ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage their own template objects"
  ON public.template_objects FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE TRIGGER update_template_objects_updated_at
  BEFORE UPDATE ON public.template_objects
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
