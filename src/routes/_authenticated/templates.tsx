import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Plus,
  Pencil,
  Trash2,
  Copy,
  RefreshCw,
  Search,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  FileStack,
  PenTool,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import {
  TemplateFormDialog,
  type TemplateRow,
} from "@/components/templates/template-form-dialog";

export const Route = createFileRoute("/_authenticated/templates")({
  component: TemplatesPage,
  head: () => ({
    meta: [
      { title: "Templates — LabelForge" },
      {
        name: "description",
        content:
          "Manage label templates: create, edit, duplicate and open in the label designer.",
      },
    ],
  }),
});

type SortKey =
  | "template_code"
  | "template_name"
  | "orientation"
  | "status"
  | "updated_at";

function TemplatesPage() {
  const { user } = Route.useRouteContext();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [orientationFilter, setOrientationFilter] = useState("all");
  const [sortKey, setSortKey] = useState<SortKey>("updated_at");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const pageSize = 25;

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<"create" | "edit" | "duplicate">(
    "create",
  );
  const [dialogInitial, setDialogInitial] = useState<TemplateRow | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const templatesQ = useQuery({
    queryKey: ["label_templates", user.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("label_templates")
        .select("*")
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as TemplateRow[];
    },
  });

  const categoriesQ = useQuery({
    queryKey: ["product-categories", user.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("products")
        .select("category")
        .not("category", "is", null);
      const set = new Set<string>();
      (data ?? []).forEach((r: any) => r.category && set.add(r.category));
      return Array.from(set).sort();
    },
  });

  const rows = templatesQ.data ?? [];

  const filtered = useMemo(() => {
    const s = search.trim().toLowerCase();
    let list = rows.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (orientationFilter !== "all" && r.orientation !== orientationFilter)
        return false;
      if (!s) return true;
      return (
        r.template_code.toLowerCase().includes(s) ||
        r.template_name.toLowerCase().includes(s) ||
        (r.description ?? "").toLowerCase().includes(s) ||
        (r.linked_product_category ?? "").toLowerCase().includes(s)
      );
    });
    list = [...list].sort((a, b) => {
      const av = (a as any)[sortKey] ?? "";
      const bv = (b as any)[sortKey] ?? "";
      if (av < bv) return sortDir === "asc" ? -1 : 1;
      if (av > bv) return sortDir === "asc" ? 1 : -1;
      return 0;
    });
    return list;
  }, [rows, search, statusFilter, orientationFilter, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageRows = filtered.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );

  const selected = useMemo(
    () => rows.find((r) => r.id === selectedId) ?? null,
    [rows, selectedId],
  );

  const openCreate = useCallback(() => {
    setDialogMode("create");
    setDialogInitial(null);
    setDialogOpen(true);
  }, []);

  const openEdit = useCallback((row: TemplateRow | null) => {
    if (!row) {
      toast.info("Select a template first.");
      return;
    }
    setDialogMode("edit");
    setDialogInitial(row);
    setDialogOpen(true);
  }, []);

  const openDuplicate = useCallback((row: TemplateRow | null) => {
    if (!row) {
      toast.info("Select a template first.");
      return;
    }
    setDialogMode("duplicate");
    setDialogInitial(row);
    setDialogOpen(true);
  }, []);

  const openDesigner = useCallback(
    (row: TemplateRow | null) => {
      if (!row) {
        toast.info("Select a template first.");
        return;
      }
      navigate({
        to: "/designer/$templateId",
        params: { templateId: row.id },
      });
    },
    [navigate],
  );

  async function confirmDelete() {
    if (!selected) return;
    const { error } = await supabase
      .from("label_templates")
      .delete()
      .eq("id", selected.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(`Deleted ${selected.template_code}`);
    setSelectedId(null);
    setDeleteOpen(false);
    qc.invalidateQueries({ queryKey: ["label_templates", user.id] });
  }

  // Keyboard shortcuts
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement)?.tagName;
      const typing =
        tag === "INPUT" || tag === "TEXTAREA" || (e.target as HTMLElement)?.isContentEditable;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "n") {
        e.preventDefault();
        openCreate();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "e") {
        e.preventDefault();
        openEdit(selected);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        document.getElementById("templates-search")?.focus();
      } else if (e.key === "Delete" && !typing && selected) {
        e.preventDefault();
        setDeleteOpen(true);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openCreate, openEdit, selected]);

  function toggleSort(k: SortKey) {
    if (sortKey === k) setSortDir(sortDir === "asc" ? "desc" : "asc");
    else {
      setSortKey(k);
      setSortDir("asc");
    }
  }

  const SortIcon = ({ k }: { k: SortKey }) =>
    sortKey !== k ? (
      <ArrowUpDown className="h-3 w-3 opacity-50" />
    ) : sortDir === "asc" ? (
      <ArrowUp className="h-3 w-3" />
    ) : (
      <ArrowDown className="h-3 w-3" />
    );

  return (
    <div className="h-full flex flex-col">
      {/* TOOLBAR */}
      <div className="border-b border-slate-200 bg-white px-4 py-2 flex items-center gap-2 flex-wrap">
        <Button size="sm" onClick={openCreate}>
          <Plus className="h-4 w-4 mr-1.5" /> New Template
        </Button>
        <Button
          size="sm"
          variant="default"
          onClick={() => openDesigner(selected)}
          disabled={!selected}
        >
          <PenTool className="h-4 w-4 mr-1.5" /> Open Designer
        </Button>
        <Separator orientation="vertical" className="h-6" />
        <Button
          size="sm"
          variant="outline"
          onClick={() => openEdit(selected)}
          disabled={!selected}
        >
          <Pencil className="h-4 w-4 mr-1.5" /> Edit
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => openDuplicate(selected)}
          disabled={!selected}
        >
          <Copy className="h-4 w-4 mr-1.5" /> Duplicate
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="text-destructive"
          onClick={() => setDeleteOpen(true)}
          disabled={!selected}
        >
          <Trash2 className="h-4 w-4 mr-1.5" /> Delete
        </Button>
        <Separator orientation="vertical" className="h-6" />
        <Button
          size="sm"
          variant="ghost"
          onClick={() => qc.invalidateQueries({ queryKey: ["label_templates", user.id] })}
        >
          <RefreshCw
            className={cn(
              "h-4 w-4 mr-1.5",
              templatesQ.isFetching && "animate-spin",
            )}
          />
          Refresh
        </Button>

        <div className="ml-auto flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              id="templates-search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search templates… (Ctrl+F)"
              className="h-8 w-64 pl-7 text-sm"
            />
          </div>
          <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setPage(1); }}>
            <SelectTrigger className="h-8 w-32 text-sm"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All status</SelectItem>
              <SelectItem value="draft">Draft</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="archived">Archived</SelectItem>
            </SelectContent>
          </Select>
          <Select value={orientationFilter} onValueChange={(v) => { setOrientationFilter(v); setPage(1); }}>
            <SelectTrigger className="h-8 w-36 text-sm"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All orientations</SelectItem>
              <SelectItem value="landscape">Landscape</SelectItem>
              <SelectItem value="portrait">Portrait</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* BODY */}
      <div className="flex-1 min-h-0 flex">
        {/* TABLE */}
        <div className="flex-1 min-w-0 flex flex-col bg-white">
          <ScrollArea className="flex-1">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 sticky top-0 z-10">
                <tr className="text-left text-xs text-slate-500 uppercase">
                  <Th onClick={() => toggleSort("template_code")}>
                    Code <SortIcon k="template_code" />
                  </Th>
                  <Th onClick={() => toggleSort("template_name")}>
                    Name <SortIcon k="template_name" />
                  </Th>
                  <th className="px-3 py-2 font-medium">Size</th>
                  <Th onClick={() => toggleSort("orientation")}>
                    Orientation <SortIcon k="orientation" />
                  </Th>
                  <Th onClick={() => toggleSort("status")}>
                    Status <SortIcon k="status" />
                  </Th>
                  <Th onClick={() => toggleSort("updated_at")}>
                    Updated <SortIcon k="updated_at" />
                  </Th>
                  <th className="px-3 py-2 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {templatesQ.isLoading ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-16 text-center text-muted-foreground">
                      Loading templates…
                    </td>
                  </tr>
                ) : pageRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-16 text-center">
                      <FileStack className="h-8 w-8 mx-auto text-slate-300 mb-2" />
                      <div className="text-sm font-medium">No templates found</div>
                      <p className="text-xs text-muted-foreground mt-1">
                        {rows.length === 0
                          ? "Create your first template to get started."
                          : "Try clearing your filters."}
                      </p>
                    </td>
                  </tr>
                ) : (
                  pageRows.map((r) => (
                    <tr
                      key={r.id}
                      onClick={() => setSelectedId(r.id)}
                      onDoubleClick={() => openDesigner(r)}
                      className={cn(
                        "border-b border-slate-100 cursor-pointer hover:bg-slate-50",
                        selectedId === r.id && "bg-primary/5 hover:bg-primary/5",
                      )}
                    >
                      <td className="px-3 py-2 font-mono text-xs">{r.template_code}</td>
                      <td className="px-3 py-2 font-medium">{r.template_name}</td>
                      <td className="px-3 py-2 tabular-nums text-xs text-slate-600">
                        {Number(r.label_width_mm)} × {Number(r.label_height_mm)} mm
                      </td>
                      <td className="px-3 py-2 capitalize">{r.orientation}</td>
                      <td className="px-3 py-2">
                        <StatusBadge status={r.status} />
                      </td>
                      <td className="px-3 py-2 text-xs text-slate-500">
                        {new Date(r.updated_at).toLocaleString()}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex justify-end gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2"
                            onClick={(e) => {
                              e.stopPropagation();
                              openDesigner(r);
                            }}
                          >
                            <PenTool className="h-3.5 w-3.5 mr-1" />
                            Open Designer
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </ScrollArea>

          {/* Pagination */}
          <div className="border-t border-slate-200 px-4 py-2 flex items-center justify-between text-xs text-muted-foreground">
            <div>
              {filtered.length} template{filtered.length !== 1 ? "s" : ""} · Page {currentPage} of {totalPages}
            </div>
            <div className="flex items-center gap-1">
              <Button
                size="sm"
                variant="ghost"
                className="h-7 w-7 p-0"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 w-7 p-0"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>

        {/* DETAIL PANEL */}
        <aside className="w-80 shrink-0 border-l border-slate-200 bg-slate-50 flex flex-col">
          {selected ? (
            <ScrollArea className="flex-1">
              <div className="p-4 space-y-4">
                <div>
                  <div className="text-[10px] uppercase tracking-wide text-slate-500">
                    Template
                  </div>
                  <div className="text-lg font-semibold leading-tight">
                    {selected.template_name}
                  </div>
                  <div className="font-mono text-xs text-slate-500 mt-0.5">
                    {selected.template_code}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-md p-4 flex items-center justify-center">
                  <LabelPreview
                    width={Number(selected.label_width_mm)}
                    height={Number(selected.label_height_mm)}
                    orientation={selected.orientation}
                  />
                </div>

                <DetailRow label="Dimensions">
                  {Number(selected.label_width_mm)} × {Number(selected.label_height_mm)} mm
                </DetailRow>
                <DetailRow label="Orientation">
                  <span className="capitalize">{selected.orientation}</span>
                </DetailRow>
                <DetailRow label="Status">
                  <StatusBadge status={selected.status} />
                </DetailRow>
                <DetailRow label="Linked category">
                  {selected.linked_product_category || (
                    <span className="text-slate-400">—</span>
                  )}
                </DetailRow>
                <DetailRow label="Description">
                  <div className="text-sm text-slate-700 whitespace-pre-wrap">
                    {selected.description || (
                      <span className="text-slate-400">No description</span>
                    )}
                  </div>
                </DetailRow>
                <DetailRow label="Created">
                  {new Date(selected.created_at).toLocaleString()}
                </DetailRow>
                <DetailRow label="Updated">
                  {new Date(selected.updated_at).toLocaleString()}
                </DetailRow>

                <div className="pt-2 space-y-2">
                  <Button className="w-full" onClick={() => openDesigner(selected)}>
                    <PenTool className="h-4 w-4 mr-2" /> Open in Designer
                  </Button>
                  <div className="grid grid-cols-2 gap-2">
                    <Button variant="outline" onClick={() => openEdit(selected)}>
                      <Pencil className="h-4 w-4 mr-1.5" /> Edit
                    </Button>
                    <Button variant="outline" onClick={() => openDuplicate(selected)}>
                      <Copy className="h-4 w-4 mr-1.5" /> Duplicate
                    </Button>
                  </div>
                </div>
              </div>
            </ScrollArea>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-6">
              <FileStack className="h-10 w-10 text-slate-300 mb-3" />
              <div className="text-sm font-medium">No template selected</div>
              <p className="text-xs text-muted-foreground mt-1">
                Select a row to see details, or create a new template.
              </p>
            </div>
          )}
        </aside>
      </div>

      {/* DIALOGS */}
      <TemplateFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        mode={dialogMode}
        userId={user.id}
        initial={dialogInitial}
        categories={categoriesQ.data ?? []}
        onSaved={() =>
          qc.invalidateQueries({ queryKey: ["label_templates", user.id] })
        }
      />

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete template?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete{" "}
              <span className="font-semibold">{selected?.template_name}</span> (
              {selected?.template_code}). This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Th({
  children,
  onClick,
}: {
  children: React.ReactNode;
  onClick?: () => void;
}) {
  return (
    <th
      onClick={onClick}
      className={cn(
        "px-3 py-2 font-medium select-none",
        onClick && "cursor-pointer hover:text-slate-700",
      )}
    >
      <span className="inline-flex items-center gap-1">{children}</span>
    </th>
  );
}

function DetailRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-0.5">
      <div className="text-[10px] uppercase tracking-wide text-slate-500">
        {label}
      </div>
      <div className="text-sm">{children}</div>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const tone =
    status === "active"
      ? "bg-emerald-100 text-emerald-700"
      : status === "archived"
        ? "bg-slate-200 text-slate-600"
        : "bg-amber-100 text-amber-700";
  return (
    <Badge variant="outline" className={cn("border-0 capitalize", tone)}>
      {status}
    </Badge>
  );
}

function LabelPreview({
  width,
  height,
  orientation,
}: {
  width: number;
  height: number;
  orientation: string;
}) {
  const maxW = 200;
  const maxH = 120;
  const w = orientation === "portrait" && width > height ? height : width;
  const h = orientation === "portrait" && width > height ? width : height;
  const scale = Math.min(maxW / w, maxH / h);
  const pxW = Math.max(24, w * scale);
  const pxH = Math.max(16, h * scale);
  return (
    <div
      className="border-2 border-dashed border-slate-300 rounded bg-slate-50 flex items-center justify-center text-[10px] text-slate-400"
      style={{ width: pxW, height: pxH }}
    >
      {w} × {h} mm
    </div>
  );
}
