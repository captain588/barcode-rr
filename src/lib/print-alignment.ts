// Print Alignment helper.
//
// Loads per-cell (row, column) X/Y offsets in millimeters for a given
// printer + label-sheet pair from the `print_alignment_profiles` table.
// The result is passed to `generateLabelSheetPdf` as `cellOffsets` and
// applied as the FINAL positioning layer — after the Sheet Master grid
// formula and printer calibration. Sheet geometry, template coordinates
// and barcode positions are never modified by this layer.

import { supabase } from "@/integrations/supabase/client";
import type { PdfCellOffset } from "@/lib/pdf-engine";

export type AlignmentRow = {
  id: string;
  printer_id: string;
  sheet_id: string;
  row: number;
  column: number;
  x_offset_mm: number;
  y_offset_mm: number;
  updated_at: string;
};

export async function loadCellOffsets(
  printerId: string | null | undefined,
  sheetId: string | null | undefined,
): Promise<PdfCellOffset[]> {
  if (!printerId || !sheetId) return [];
  const { data, error } = await supabase
    .from("print_alignment_profiles")
    .select("row, column, x_offset_mm, y_offset_mm")
    .eq("printer_id", printerId)
    .eq("sheet_id", sheetId);
  if (error) throw error;
  return (data ?? []).map((r: any) => ({
    row: Number(r.row),
    column: Number(r.column),
    xMm: Number(r.x_offset_mm) || 0,
    yMm: Number(r.y_offset_mm) || 0,
  }));
}

export async function loadAlignmentRows(
  printerId: string,
  sheetId: string,
): Promise<AlignmentRow[]> {
  const { data, error } = await supabase
    .from("print_alignment_profiles")
    .select("id, printer_id, sheet_id, row, column, x_offset_mm, y_offset_mm, updated_at")
    .eq("printer_id", printerId)
    .eq("sheet_id", sheetId);
  if (error) throw error;
  return (data ?? []) as AlignmentRow[];
}
