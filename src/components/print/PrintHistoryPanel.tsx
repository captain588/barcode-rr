// Print History panel — collapsible, integrated into Print Workspace right column.
// Stores every successful print job and offers Reprint / View / Download / Delete.

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronDown,
  ChevronRight,
  RotateCcw,
  Eye,
  Trash2,
  Copy,
  Search,
  History,
  CheckCircle2,
  AlertTriangle,
  Clock,
} from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

export type PrintHistoryRow = {
  id: string;
  user_id: string;
  print_job_id: string;
  product_id: string | null;
  template_id: string | null;
  label_sheet_id: string | null;
  printer_id: string | null;
  printer_profile_id: string | null;
  printer_name: string | null;
  product_code: string | null;
  product_name: string | null;
  template_name: string | null;
  sheet_name: string | null;
  copies: number;
  labels_per_product: number;
  labels_printed: number;
  pdf_reference: string | null;
  pdf_byte_size: number | null;
  calibration_reference: {
    hOffsetMm: number;
    vOffsetMm: number;
    scale: number;
  } | null;
  print_settings: {
    copies?: number;
    autoRotate?: boolean;
    orientation?: "auto" | "portrait" | "landscape";
    fitPage?: boolean;
    collate?: boolean;
  } | null;
  status: string;
  message: string | null;
  printed_by: string | null;
  created_at: string;
};

type Filter = "all" | "today" | "yesterday" | "this_week" | "this_month";

function startOf(kind: Filter): number {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  if (kind === "today") return d.getTime();
  if (kind === "yesterday") return d.getTime() - 86400000;
  if (kind === "this_week") {
    const day = d.getDay(); // 0 = Sunday
    return d.getTime() - day * 86400000;
  }
  if (kind === "this_month") {
    d.setDate(1);
    return d.getTime();
  }
  return 0;
}

function endOf(kind: Filter): number {
  if (kind === "yesterday") {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }
  return Date.now() + 1;
}

export function PrintHistoryPanel({
  onReprint,
  onView,
  onDownload,
}: {
  onReprint: (row: PrintHistoryRow) => void;
  onView: (row: PrintHistoryRow) => void;
  onDownload: (row: PrintHistoryRow) => void;
}) {
  const qc = useQueryClient();
  const [expanded, setExpanded] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [printerFilter, setPrinterFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [busyId, setBusyId] = useState<string | null>(null);

  const historyQ = useQuery({
    queryKey: ["print_history"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("print_history")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data ?? []) as PrintHistoryRow[];
    },
  });

  const rows = historyQ.data ?? [];

  const printerOptions = useMemo(() => {
    const s = new Set<string>();
    rows.forEach((r) => r.printer_name && s.add(r.printer_name));
    return Array.from(s).sort();
  }, [rows]);

  const filtered = useMemo(() => {
    const s = search.trim().toLowerCase();
    const from = filter === "all" ? 0 : startOf(filter);
    const to = filter === "all" ? Number.MAX_SAFE_INTEGER : endOf(filter);
    return rows
      .filter((r) => {
        const ts = new Date(r.created_at).getTime();
        if (ts < from || ts > to) return false;
        if (statusFilter !== "all" && r.status !== statusFilter) return false;
        if (printerFilter !== "all" && r.printer_name !== printerFilter) return false;
        if (!s) return true;
        return (
          (r.product_code ?? "").toLowerCase().includes(s) ||
          (r.product_name ?? "").toLowerCase().includes(s) ||
          (r.template_name ?? "").toLowerCase().includes(s) ||
          (r.sheet_name ?? "").toLowerCase().includes(s) ||
          (r.printer_name ?? "").toLowerCase().includes(s)
        );
      })
      .slice(0, 20);
  }, [rows, search, filter, printerFilter, statusFilter]);

  const stats = useMemo(() => {
    const t0 = startOf("today");
    const today = rows.filter((r) => new Date(r.created_at).getTime() >= t0);
    return {
      todayJobs: today.length,
      todayLabels: today.reduce((a, r) => a + (r.labels_printed || 0), 0),
      success: rows.filter((r) => r.status === "completed").length,
      failed: rows.filter((r) => r.status === "failed").length,
      last: rows[0]?.created_at ?? null,
    };
  }, [rows]);

  async function deleteRow(row: PrintHistoryRow) {
    setBusyId(row.id);
    const { error } = await supabase.from("print_history").delete().eq("id", row.id);
    setBusyId(null);
    if (error) return toast.error(error.message);
    toast.success("History record deleted.");
    qc.invalidateQueries({ queryKey: ["print_history"] });
  }

  async function duplicate(row: PrintHistoryRow) {
    setBusyId(row.id);
    const {
      id: _id,
      user_id: _uid,
      created_at: _c,
      ...copy
    } = row;
    void _id; void _uid; void _c;
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) {
      setBusyId(null);
      return;
    }
    const { error } = await supabase.from("print_history").insert({
      ...copy,
      user_id: u.user.id,
      print_job_id: crypto.randomUUID(),
      status: "duplicated",
      message: `Duplicated from ${new Date(row.created_at).toLocaleString()}`,
    });
    setBusyId(null);
    if (error) return toast.error(error.message);
    toast.success("Job duplicated.");
    qc.invalidateQueries({ queryKey: ["print_history"] });
  }

  return (
    <div className="border-t">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center justify-between px-3 py-2 hover:bg-slate-50"
      >
        <div className="flex items-center gap-1.5">
          {expanded ? (
            <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-slate-500" />
          )}
          <History className="h-3.5 w-3.5 text-slate-500" />
          <span className="text-[11px] font-semibold uppercase text-slate-500">
            Print History
          </span>
          <span className="text-[10px] text-muted-foreground">
            ({rows.length})
          </span>
        </div>
        {!expanded && stats.last && (
          <span className="text-[10px] text-muted-foreground">
            last · {new Date(stats.last).toLocaleTimeString()}
          </span>
        )}
      </button>

      {expanded && (
        <div className="flex flex-col">
          {/* Stats */}
          <div className="px-3 pb-2 grid grid-cols-2 gap-1.5">
            <Stat label="Today" value={stats.todayJobs.toString()} />
            <Stat label="Labels" value={stats.todayLabels.toString()} />
            <Stat label="Success" value={stats.success.toString()} tone="success" />
            <Stat label="Failed" value={stats.failed.toString()} tone={stats.failed ? "danger" : "muted"} />
          </div>

          {/* Filters */}
          <div className="px-3 pb-2 space-y-1.5">
            <div className="relative">
              <Search className="h-3 w-3 absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search product, template, printer…"
                className="pl-7 h-7 text-[11px]"
              />
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <Select value={filter} onValueChange={(v) => setFilter(v as Filter)}>
                <SelectTrigger className="h-7 text-[10px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All time</SelectItem>
                  <SelectItem value="today">Today</SelectItem>
                  <SelectItem value="yesterday">Yesterday</SelectItem>
                  <SelectItem value="this_week">This week</SelectItem>
                  <SelectItem value="this_month">This month</SelectItem>
                </SelectContent>
              </Select>
              <Select value={printerFilter} onValueChange={setPrinterFilter}>
                <SelectTrigger className="h-7 text-[10px]"><SelectValue placeholder="Printer" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Any printer</SelectItem>
                  {printerOptions.map((p) => (
                    <SelectItem key={p} value={p}>{p}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="h-7 text-[10px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Any status</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="failed">Failed</SelectItem>
                  <SelectItem value="duplicated">Duplicated</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="max-h-[360px] overflow-auto border-t">
            {historyQ.isLoading ? (
              <div className="p-4 text-center text-[11px] text-muted-foreground">
                Loading…
              </div>
            ) : filtered.length === 0 ? (
              <div className="p-4 text-center text-[11px] text-muted-foreground">
                No history yet.
              </div>
            ) : (
              filtered.map((r) => (
                <HistoryRow
                  key={r.id}
                  row={r}
                  busy={busyId === r.id}
                  onReprint={() => onReprint(r)}
                  onView={() => onView(r)}
                  onDownload={() => onDownload(r)}
                  onDuplicate={() => duplicate(r)}
                  onDelete={() => deleteRow(r)}
                />
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  tone = "muted",
}: {
  label: string;
  value: string;
  tone?: "muted" | "success" | "danger";
}) {
  return (
    <div
      className={cn(
        "rounded border px-2 py-1",
        tone === "success" && "bg-emerald-50 border-emerald-200",
        tone === "danger" && "bg-red-50 border-red-200",
        tone === "muted" && "bg-slate-50 border-slate-200",
      )}
    >
      <div className="text-[9px] uppercase tracking-wide text-slate-500">{label}</div>
      <div className="text-xs font-semibold text-slate-800">{value}</div>
    </div>
  );
}

function HistoryRow({
  row,
  busy,
  onReprint,
  onView,
  onDownload,
  onDuplicate,
  onDelete,
}: {
  row: PrintHistoryRow;
  busy: boolean;
  onReprint: () => void;
  onView: () => void;
  onDownload: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const icon =
    row.status === "completed" ? (
      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
    ) : row.status === "failed" ? (
      <AlertTriangle className="h-3.5 w-3.5 text-red-600" />
    ) : (
      <Clock className="h-3.5 w-3.5 text-amber-600" />
    );
  const dt = new Date(row.created_at);
  return (
    <div className="px-2.5 py-2 border-b group hover:bg-slate-50">
      <div className="flex items-start gap-1.5">
        <div className="mt-0.5">{icon}</div>
        <div className="flex-1 min-w-0">
          <div className="text-[11px] font-medium truncate">
            {row.product_name ?? "—"}
          </div>
          <div className="text-[10px] text-muted-foreground truncate">
            {row.product_code ?? "—"} · {row.labels_printed} label
            {row.labels_printed === 1 ? "" : "s"}
            {row.copies > 1 ? ` · ×${row.copies}` : ""}
          </div>
          <div className="text-[10px] text-muted-foreground truncate">
            {row.template_name ?? "—"}
            {row.printer_name ? ` · ${row.printer_name}` : ""}
          </div>
          <div className="text-[10px] text-slate-400">
            {dt.toLocaleDateString()} {dt.toLocaleTimeString()}
          </div>
        </div>
      </div>
      <div className="flex items-center gap-0.5 mt-1.5 opacity-70 group-hover:opacity-100">
        <Button
          size="sm"
          variant="ghost"
          className="h-6 px-1.5 text-[10px] gap-1"
          onClick={onReprint}
          disabled={busy}
          title="Reprint using stored configuration"
        >
          <RotateCcw className="h-3 w-3" /> Reprint
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-6 px-1.5 text-[10px] gap-1"
          onClick={onView}
          disabled={busy}
          title="View PDF"
        >
          <Eye className="h-3 w-3" /> View
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-6 px-1.5 text-[10px] gap-1"
          onClick={onDownload}
          disabled={busy}
          title="Download PDF"
        >
          PDF
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-6 px-1.5 text-[10px] gap-1"
          onClick={onDuplicate}
          disabled={busy}
          title="Duplicate job"
        >
          <Copy className="h-3 w-3" />
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-6 px-1.5 text-[10px] gap-1 text-red-600 hover:text-red-700 ml-auto"
          onClick={onDelete}
          disabled={busy}
          title="Delete history record"
        >
          <Trash2 className="h-3 w-3" />
        </Button>
      </div>
    </div>
  );
}
