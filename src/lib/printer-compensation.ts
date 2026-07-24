// Printer Compensation helper.
//
// Loads the user's default hardware compensation profile — a single (x, y)
// millimetre shift applied to every label origin exactly once during PDF
// generation. Compensates for a printer's own hardware origin drift without
// touching sheet geometry, template coordinates, barcodes, or the grid
// engine.

import { supabase } from "@/integrations/supabase/client";
import type { PdfHardwareOffset } from "@/lib/pdf-engine";

export type CompensationProfile = {
  id: string;
  user_id: string;
  name: string;
  h_offset_mm: number;
  v_offset_mm: number;
  is_default: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export const ZERO_OFFSET: PdfHardwareOffset = { xMm: 0, yMm: 0 };

/**
 * Resolves the user's default Printer Compensation offset. Called by every
 * print / preview / batch entry point so the same pipeline is used
 * everywhere. Returns {0,0} when no default is set.
 */
export async function loadHardwareOffset(): Promise<PdfHardwareOffset> {
  const { data, error } = await supabase
    .from("printer_compensation_profiles")
    .select("h_offset_mm, v_offset_mm")
    .eq("is_default", true)
    .maybeSingle();
  if (error || !data) return ZERO_OFFSET;
  return {
    xMm: Number((data as any).h_offset_mm) || 0,
    yMm: Number((data as any).v_offset_mm) || 0,
  };
}

export async function listCompensationProfiles(): Promise<CompensationProfile[]> {
  const { data, error } = await supabase
    .from("printer_compensation_profiles")
    .select("*")
    .order("created_at");
  if (error) throw error;
  return (data ?? []) as unknown as CompensationProfile[];
}
