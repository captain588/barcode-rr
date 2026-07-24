// Print Alignment helper.
//
// Loads per-cell (row, column) X/Y offsets in millimeters for a given
// printer + label-sheet pair. Composes them from a full alignment profile
// with four hierarchical layers:
//
//   finalOffset(r, c) =
//       sheetOffset
//     + rowOffset(r)
//     + colOffset(c)
//     + labelOffset(r, c)
//
// The result is passed to `generateLabelSheetPdf` as `cellOffsets` and
// applied as the FINAL positioning layer — after the Sheet Master grid
// formula and printer calibration. Sheet geometry, template coordinates
// and barcode positions are never modified by this layer.

import { supabase } from "@/integrations/supabase/client";
import type { PdfCellOffset } from "@/lib/pdf-engine";

export type XY = { x: number; y: number };

export type ProfileState = {
  sheet: XY;
  rows: Record<number, XY>; // key: row index (0-based)
  cols: Record<number, XY>; // key: column index (0-based)
  labels: Record<string, XY>; // key: `${r}:${c}`
};

export type ProfileRow = {
  id: string;
  user_id: string;
  printer_id: string;
  sheet_id: string;
  name: string;
  is_default: boolean;
  sheet_x_mm: number;
  sheet_y_mm: number;
  created_at: string;
  updated_at: string;
};

export const cellKey = (r: number, c: number) => `${r}:${c}`;
export const emptyState = (): ProfileState => ({ sheet: { x: 0, y: 0 }, rows: {}, cols: {}, labels: {} });

// ----- Loading the composed per-cell offsets used by the PDF engine -----

async function fetchSheetDims(
  sheetId: string,
): Promise<{ rows: number; columns: number } | null> {
  const { data, error } = await supabase
    .from("label_sheets")
    .select("rows, columns")
    .eq("id", sheetId)
    .maybeSingle();
  if (error || !data) return null;
  return { rows: Number(data.rows), columns: Number(data.columns) };
}

/**
 * Called by the print pipeline. Resolves the default alignment profile for
 * the (user, printer, sheet) triple and returns composed per-cell offsets.
 * Returns `[]` when there is no profile or no non-zero cells.
 */
export async function loadCellOffsets(
  printerId: string | null | undefined,
  sheetId: string | null | undefined,
): Promise<PdfCellOffset[]> {
  if (!printerId || !sheetId) return [];

  const profileQ = await supabase
    .from("alignment_profiles")
    .select("id, sheet_x_mm, sheet_y_mm")
    .eq("printer_id", printerId)
    .eq("sheet_id", sheetId)
    .eq("is_default", true)
    .maybeSingle();
  if (profileQ.error || !profileQ.data) return [];

  const profileId = (profileQ.data as any).id as string;
  const sheetOff: XY = {
    x: Number((profileQ.data as any).sheet_x_mm) || 0,
    y: Number((profileQ.data as any).sheet_y_mm) || 0,
  };

  const offsetsQ = await supabase
    .from("alignment_offsets")
    .select("scope, row_idx, col_idx, x_mm, y_mm")
    .eq("profile_id", profileId);
  if (offsetsQ.error) return [];

  const rows: Record<number, XY> = {};
  const cols: Record<number, XY> = {};
  const labels: Record<string, XY> = {};
  for (const r of (offsetsQ.data ?? []) as any[]) {
    const x = Number(r.x_mm) || 0;
    const y = Number(r.y_mm) || 0;
    if (r.scope === "row") rows[Number(r.row_idx)] = { x, y };
    else if (r.scope === "column") cols[Number(r.col_idx)] = { x, y };
    else if (r.scope === "label")
      labels[cellKey(Number(r.row_idx), Number(r.col_idx))] = { x, y };
  }

  const dims = await fetchSheetDims(sheetId);
  if (!dims) return [];

  const out: PdfCellOffset[] = [];
  for (let r = 0; r < dims.rows; r++) {
    for (let c = 0; c < dims.columns; c++) {
      const rOff = rows[r] ?? { x: 0, y: 0 };
      const cOff = cols[c] ?? { x: 0, y: 0 };
      const lOff = labels[cellKey(r, c)] ?? { x: 0, y: 0 };
      const xMm = sheetOff.x + rOff.x + cOff.x + lOff.x;
      const yMm = sheetOff.y + rOff.y + cOff.y + lOff.y;
      if (Math.abs(xMm) > 0.0005 || Math.abs(yMm) > 0.0005) {
        out.push({ row: r, column: c, xMm, yMm });
      }
    }
  }
  return out;
}

// ----- Editor-side helpers: profiles + state IO -----

export async function listProfiles(
  printerId: string,
  sheetId: string,
): Promise<ProfileRow[]> {
  const { data, error } = await supabase
    .from("alignment_profiles")
    .select("*")
    .eq("printer_id", printerId)
    .eq("sheet_id", sheetId)
    .order("created_at");
  if (error) throw error;
  return (data ?? []) as unknown as ProfileRow[];
}

export async function createProfile(params: {
  printerId: string;
  sheetId: string;
  name: string;
  makeDefault?: boolean;
}): Promise<ProfileRow> {
  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id;
  if (!userId) throw new Error("Not signed in");

  if (params.makeDefault) {
    await supabase
      .from("alignment_profiles")
      .update({ is_default: false } as any)
      .eq("printer_id", params.printerId)
      .eq("sheet_id", params.sheetId)
      .eq("is_default", true);
  }

  const { data, error } = await supabase
    .from("alignment_profiles")
    .insert({
      user_id: userId,
      printer_id: params.printerId,
      sheet_id: params.sheetId,
      name: params.name,
      is_default: !!params.makeDefault,
      sheet_x_mm: 0,
      sheet_y_mm: 0,
    } as any)
    .select("*")
    .single();
  if (error) throw error;
  return data as unknown as ProfileRow;
}

export async function renameProfile(id: string, name: string): Promise<void> {
  const { error } = await supabase
    .from("alignment_profiles")
    .update({ name } as any)
    .eq("id", id);
  if (error) throw error;
}

export async function deleteProfile(id: string): Promise<void> {
  const { error } = await supabase.from("alignment_profiles").delete().eq("id", id);
  if (error) throw error;
}

export async function setDefaultProfile(
  id: string,
  printerId: string,
  sheetId: string,
): Promise<void> {
  await supabase
    .from("alignment_profiles")
    .update({ is_default: false } as any)
    .eq("printer_id", printerId)
    .eq("sheet_id", sheetId)
    .eq("is_default", true);
  const { error } = await supabase
    .from("alignment_profiles")
    .update({ is_default: true } as any)
    .eq("id", id);
  if (error) throw error;
}

export async function loadProfileState(profileId: string): Promise<{
  profile: ProfileRow;
  state: ProfileState;
}> {
  const profQ = await supabase
    .from("alignment_profiles")
    .select("*")
    .eq("id", profileId)
    .single();
  if (profQ.error || !profQ.data) throw profQ.error ?? new Error("Profile not found");
  const profile = profQ.data as unknown as ProfileRow;

  const offQ = await supabase
    .from("alignment_offsets")
    .select("scope, row_idx, col_idx, x_mm, y_mm")
    .eq("profile_id", profileId);
  if (offQ.error) throw offQ.error;

  const state: ProfileState = {
    sheet: { x: Number(profile.sheet_x_mm) || 0, y: Number(profile.sheet_y_mm) || 0 },
    rows: {},
    cols: {},
    labels: {},
  };
  for (const r of (offQ.data ?? []) as any[]) {
    const xy: XY = { x: Number(r.x_mm) || 0, y: Number(r.y_mm) || 0 };
    if (r.scope === "row") state.rows[Number(r.row_idx)] = xy;
    else if (r.scope === "column") state.cols[Number(r.col_idx)] = xy;
    else if (r.scope === "label")
      state.labels[cellKey(Number(r.row_idx), Number(r.col_idx))] = xy;
  }
  return { profile, state };
}

/** Replace all offsets and sheet-level values for a profile. */
export async function saveProfileState(
  profileId: string,
  state: ProfileState,
): Promise<void> {
  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id;
  if (!userId) throw new Error("Not signed in");

  const up = await supabase
    .from("alignment_profiles")
    .update({
      sheet_x_mm: round3(state.sheet.x),
      sheet_y_mm: round3(state.sheet.y),
    } as any)
    .eq("id", profileId);
  if (up.error) throw up.error;

  const del = await supabase
    .from("alignment_offsets")
    .delete()
    .eq("profile_id", profileId);
  if (del.error) throw del.error;

  const rows: any[] = [];
  for (const [k, v] of Object.entries(state.rows)) {
    if (Math.abs(v.x) < 0.0005 && Math.abs(v.y) < 0.0005) continue;
    rows.push({
      profile_id: profileId, user_id: userId, scope: "row",
      row_idx: Number(k), col_idx: null, x_mm: round3(v.x), y_mm: round3(v.y),
    });
  }
  for (const [k, v] of Object.entries(state.cols)) {
    if (Math.abs(v.x) < 0.0005 && Math.abs(v.y) < 0.0005) continue;
    rows.push({
      profile_id: profileId, user_id: userId, scope: "column",
      row_idx: null, col_idx: Number(k), x_mm: round3(v.x), y_mm: round3(v.y),
    });
  }
  for (const [k, v] of Object.entries(state.labels)) {
    if (Math.abs(v.x) < 0.0005 && Math.abs(v.y) < 0.0005) continue;
    const [r, c] = k.split(":").map(Number);
    rows.push({
      profile_id: profileId, user_id: userId, scope: "label",
      row_idx: r, col_idx: c, x_mm: round3(v.x), y_mm: round3(v.y),
    });
  }
  if (rows.length) {
    const ins = await supabase.from("alignment_offsets").insert(rows as any);
    if (ins.error) throw ins.error;
  }
}

export async function duplicateProfile(params: {
  sourceId: string;
  targetPrinterId: string;
  targetSheetId: string;
  newName: string;
  makeDefault?: boolean;
}): Promise<ProfileRow> {
  const { profile, state } = await loadProfileState(params.sourceId);
  void profile;
  const created = await createProfile({
    printerId: params.targetPrinterId,
    sheetId: params.targetSheetId,
    name: params.newName,
    makeDefault: params.makeDefault,
  });
  await saveProfileState(created.id, state);
  return created;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}
