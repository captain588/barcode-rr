import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Plus,
  Pencil,
  Trash2,
  Copy,
  Upload,
  Download,
  RefreshCw,
  Search,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Package,
  ChevronLeft,
  ChevronRight,
  Columns3,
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
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { ProductFormDialog, type ProductRow } from "@/components/products/product-form-dialog";

export const Route = createFileRoute("/_authenticated/products")({
  component: ProductsPage,
  head: () => ({
    meta: [
      { title: "Products — LabelForge" },
      { name: "description", content: "Master product catalog for barcode label design and printing." },
      { property: "og:title", content: "Products — LabelForge" },
      { property: "og:description", content: "Manage the master product catalog for label design and printing." },
    ],
  }),
});

type SortKey = "product_code" | "model_name" | "created_at" | "mrp";
type SortDir = "asc" | "desc";

type ColKey = "product_code" | "barcode" | "model" | "category" | "color" | "size" | "mrp" | "status" | "actions";

const ALL_COLS: { key: ColKey; label: string; width: number }[] = [
  { key: "product_code", label: "Code", width: 140 },
  { key: "barcode", label: "Barcode", width: 160 },
  { key: "model", label: "Model", width: 220 },
  { key: "category", label: "Category", width: 140 },
  { key: "color", label: "Color", width: 100 },
  { key: "size", label: "Size", width: 80 },
  { key: "mrp", label: "MRP", width: 100 },
  { key: "status", label: "Status", width: 90 },
  { key: "actions", label: "", width: 100 },
];

const PAGE_SIZE = 25;

function ProductsPage() {
  const qc = useQueryClient();
  const [userId, setUserId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<string>("__all__");
  const [brand, setBrand] = useState<string>("__all__");
  const [color, setColor] = useState<string>("__all__");
  const [status, setStatus] = useState<string>("__all__");
  const [sortKey, setSortKey] = useState<SortKey>("created_at");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [colWidths, setColWidths] = useState<Record<ColKey, number>>(
    () => Object.fromEntries(ALL_COLS.map((c) => [c.key, c.width])) as Record<ColKey, number>,
  );
  const [visibleCols, setVisibleCols] = useState<Record<ColKey, boolean>>(
    () => Object.fromEntries(ALL_COLS.map((c) => [c.key, true])) as Record<ColKey, boolean>,
  );
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<"create" | "edit" | "duplicate">("create");
  const [dialogSource, setDialogSource] = useState<ProductRow | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null));
  }, []);

  const { data: products = [], isLoading, refetch, isFetching } = useQuery({
    queryKey: ["products", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as ProductRow[];
    },
    enabled: !!userId,
  });

  const categories = useMemo(
    () => Array.from(new Set(products.map((p) => p.category).filter(Boolean))).sort(),
    [products],
  );
  const brands = useMemo(
    () => Array.from(new Set(products.map((p) => p.brand ?? "").filter(Boolean))).sort(),
    [products],
  );
  const colors = useMemo(
    () => Array.from(new Set(products.map((p) => p.color ?? "").filter(Boolean))).sort(),
    [products],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let rows = products.filter((p) => {
      if (category !== "__all__" && p.category !== category) return false;
      if (brand !== "__all__" && (p.brand ?? "") !== brand) return false;
      if (color !== "__all__" && (p.color ?? "") !== color) return false;
      if (status === "active" && !p.is_active) return false;
      if (status === "inactive" && p.is_active) return false;
      if (q) {
        const hay = [
          p.product_code,
          p.barcode,
          p.model_name,
          p.category,
          p.color ?? "",
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    rows = [...rows].sort((a, b) => {
      let av: string | number = "";
      let bv: string | number = "";
      switch (sortKey) {
        case "product_code":
          av = a.product_code;
          bv = b.product_code;
          break;
        case "model_name":
          av = a.model_name;
          bv = b.model_name;
          break;
        case "mrp":
          av = a.mrp;
          bv = b.mrp;
          break;
        case "created_at":
          av = a.created_at;
          bv = b.created_at;
          break;
      }
      const cmp = typeof av === "number" && typeof bv === "number" ? av - bv : String(av).localeCompare(String(bv));
      return sortDir === "asc" ? cmp : -cmp;
    });
    return rows;
  }, [products, search, category, brand, color, status, sortKey, sortDir]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  useEffect(() => {
    if (page > pageCount) setPage(1);
  }, [pageCount, page]);
  const paged = useMemo(
    () => filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filtered, page],
  );

  const selected = useMemo(
    () => products.find((p) => p.id === selectedId) ?? null,
    [products, selectedId],
  );

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  const openNew = useCallback(() => {
    setDialogMode("create");
    setDialogSource(null);
    setDialogOpen(true);
  }, []);
  const openEdit = useCallback((row: ProductRow) => {
    setDialogMode("edit");
    setDialogSource(row);
    setDialogOpen(true);
  }, []);
  const openDuplicate = useCallback((row: ProductRow) => {
    setDialogMode("duplicate");
    setDialogSource(row);
    setDialogOpen(true);
  }, []);
  const askDelete = useCallback((row: ProductRow) => {
    setSelectedId(row.id);
    setDeleteOpen(true);
  }, []);

  const performDelete = async () => {
    if (!selected) return;
    const { error } = await supabase.from("products").delete().eq("id", selected.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(`Deleted ${selected.product_code}`);
    setSelectedId(null);
    setDeleteOpen(false);
    void qc.invalidateQueries({ queryKey: ["products", userId] });
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const inField =
        t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "n") {
        e.preventDefault();
        openNew();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "e") {
        e.preventDefault();
        if (selected) openEdit(selected);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "Delete" && !inField) {
        if (selected) {
          e.preventDefault();
          askDelete(selected);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openNew, openEdit, askDelete, selected]);

  const exportCsv = () => {
    if (filtered.length === 0) {
      toast.info("Nothing to export");
      return;
    }
    const headers = [
      "product_code","barcode","model_name","model_number","brand","category","color","size",
      "mrp","selling_price","cost_price","hsn_code","weight","country_of_origin","description",
      "is_active","created_at","updated_at",
    ];
    const escape = (v: unknown) => {
      const s = v === null || v === undefined ? "" : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csv = [
      headers.join(","),
      ...filtered.map((p) =>
        headers.map((h) => escape((p as unknown as Record<string, unknown>)[h])).join(","),
      ),
    ].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `products-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filtered.length} products`);
  };

  // Column resize
  const startResize = (key: ColKey, e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = colWidths[key];
    const onMove = (ev: MouseEvent) => {
      const w = Math.max(60, startW + (ev.clientX - startX));
      setColWidths((prev) => ({ ...prev, [key]: w }));
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const cols = ALL_COLS.filter((c) => visibleCols[c.key]);

  const sortIcon = (key: SortKey) =>
    sortKey !== key ? (
      <ArrowUpDown className="h-3 w-3 opacity-40" />
    ) : sortDir === "asc" ? (
      <ArrowUp className="h-3 w-3" />
    ) : (
      <ArrowDown className="h-3 w-3" />
    );

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b bg-muted/30 px-4 py-2">
        <Button size="sm" onClick={openNew}>
          <Plus className="mr-1.5 h-4 w-4" /> New
        </Button>
        <Button size="sm" variant="outline" disabled={!selected} onClick={() => selected && openEdit(selected)}>
          <Pencil className="mr-1.5 h-4 w-4" /> Edit
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!selected}
          onClick={() => selected && askDelete(selected)}
        >
          <Trash2 className="mr-1.5 h-4 w-4" /> Delete
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!selected}
          onClick={() => selected && openDuplicate(selected)}
        >
          <Copy className="mr-1.5 h-4 w-4" /> Duplicate
        </Button>
        <Button size="sm" variant="outline" disabled title="Coming in a future build">
          <Upload className="mr-1.5 h-4 w-4" /> Import
        </Button>
        <Button size="sm" variant="outline" onClick={exportCsv}>
          <Download className="mr-1.5 h-4 w-4" /> Export CSV
        </Button>
        <Button size="sm" variant="outline" onClick={() => void refetch()} disabled={isFetching}>
          <RefreshCw className={cn("mr-1.5 h-4 w-4", isFetching && "animate-spin")} /> Refresh
        </Button>

        <Separator orientation="vertical" className="mx-1 h-6" />

        <div className="relative">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            ref={searchRef}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search code, barcode, model, category, color…"
            className="h-8 w-72 pl-8"
          />
        </div>

        <Select value={category} onValueChange={setCategory}>
          <SelectTrigger className="h-8 w-36"><SelectValue placeholder="Category" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">All Categories</SelectItem>
            {categories.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={brand} onValueChange={setBrand}>
          <SelectTrigger className="h-8 w-32"><SelectValue placeholder="Brand" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">All Brands</SelectItem>
            {brands.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={color} onValueChange={setColor}>
          <SelectTrigger className="h-8 w-32"><SelectValue placeholder="Color" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">All Colors</SelectItem>
            {colors.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="h-8 w-28"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">All</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="inactive">Inactive</SelectItem>
          </SelectContent>
        </Select>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm" variant="outline"><Columns3 className="mr-1.5 h-4 w-4" /> Columns</Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Visible columns</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {ALL_COLS.filter((c) => c.key !== "actions").map((c) => (
              <DropdownMenuCheckboxItem
                key={c.key}
                checked={visibleCols[c.key]}
                onCheckedChange={(v) => setVisibleCols((prev) => ({ ...prev, [c.key]: !!v }))}
              >
                {c.label}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Body */}
      <div className="flex min-h-0 flex-1">
        {/* Grid */}
        <div className="flex min-w-0 flex-1 flex-col">
          <ScrollArea className="flex-1">
            <div style={{ minWidth: cols.reduce((s, c) => s + colWidths[c.key], 0) }}>
              <table className="w-full border-collapse text-sm">
                <thead className="sticky top-0 z-10 bg-background shadow-[inset_0_-1px_0_hsl(var(--border))]">
                  <tr>
                    {cols.map((c) => {
                      const sortable: Record<ColKey, SortKey | null> = {
                        product_code: "product_code",
                        model: "model_name",
                        mrp: "mrp",
                        barcode: null,
                        category: null,
                        color: null,
                        size: null,
                        status: null,
                        actions: null,
                      };
                      const sk = sortable[c.key];
                      return (
                        <th
                          key={c.key}
                          style={{ width: colWidths[c.key], minWidth: colWidths[c.key] }}
                          className="group relative select-none px-3 py-2 text-left font-medium text-muted-foreground"
                        >
                          {sk ? (
                            <button
                              type="button"
                              onClick={() => toggleSort(sk)}
                              className="inline-flex items-center gap-1 hover:text-foreground"
                            >
                              {c.label} {sortIcon(sk)}
                            </button>
                          ) : (
                            c.label
                          )}
                          {c.key !== "actions" && (
                            <span
                              onMouseDown={(e) => startResize(c.key, e)}
                              className="absolute right-0 top-0 h-full w-1 cursor-col-resize opacity-0 group-hover:opacity-100 bg-border"
                            />
                          )}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {isLoading ? (
                    <tr>
                      <td colSpan={cols.length} className="p-8 text-center text-muted-foreground">
                        Loading products…
                      </td>
                    </tr>
                  ) : paged.length === 0 ? (
                    <tr>
                      <td colSpan={cols.length} className="p-12 text-center">
                        <div className="mx-auto flex max-w-sm flex-col items-center gap-3 text-muted-foreground">
                          <Package className="h-10 w-10 opacity-40" />
                          <div className="font-medium text-foreground">No products yet</div>
                          <div className="text-sm">
                            {products.length === 0
                              ? "Create your first product to start designing labels."
                              : "No products match your filters."}
                          </div>
                          {products.length === 0 && (
                            <Button size="sm" onClick={openNew}>
                              <Plus className="mr-1.5 h-4 w-4" /> New Product
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ) : (
                    paged.map((p) => (
                      <tr
                        key={p.id}
                        onClick={() => setSelectedId(p.id)}
                        onDoubleClick={() => openEdit(p)}
                        className={cn(
                          "cursor-pointer border-b transition-colors hover:bg-muted/40",
                          selectedId === p.id && "bg-primary/10 hover:bg-primary/15",
                        )}
                      >
                        {cols.map((c) => (
                          <td
                            key={c.key}
                            style={{ width: colWidths[c.key], minWidth: colWidths[c.key] }}
                            className="truncate px-3 py-2"
                          >
                            {renderCell(c.key, p, {
                              onEdit: () => openEdit(p),
                              onDelete: () => askDelete(p),
                              onDuplicate: () => openDuplicate(p),
                            })}
                          </td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </ScrollArea>

          {/* Bottom status bar */}
          <div className="flex items-center justify-between border-t bg-muted/30 px-4 py-1.5 text-xs text-muted-foreground">
            <div>
              {filtered.length} of {products.length} products
              {selected && <span className="ml-3">• Selected: <span className="font-medium text-foreground">{selected.product_code}</span></span>}
            </div>
            <div className="flex items-center gap-2">
              <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span>Page {page} of {pageCount}</span>
              <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => setPage((p) => Math.min(pageCount, p + 1))} disabled={page >= pageCount}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>

        {/* Detail Panel */}
        <aside className="hidden w-80 shrink-0 border-l bg-card lg:block">
          <DetailPanel product={selected} />
        </aside>
      </div>

      {userId && (
        <ProductFormDialog
          open={dialogOpen}
          mode={dialogMode}
          source={dialogSource}
          userId={userId}
          onOpenChange={setDialogOpen}
          onSaved={(row) => {
            setSelectedId(row.id);
            void qc.invalidateQueries({ queryKey: ["products", userId] });
          }}
        />
      )}

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete product?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete <span className="font-medium text-foreground">{selected?.product_code}</span> — {selected?.model_name}. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={performDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function renderCell(
  key: ColKey,
  p: ProductRow,
  actions: { onEdit: () => void; onDelete: () => void; onDuplicate: () => void },
) {
  switch (key) {
    case "product_code":
      return <span className="font-mono text-xs font-medium">{p.product_code}</span>;
    case "barcode":
      return <span className="font-mono text-xs">{p.barcode}</span>;
    case "model":
      return (
        <div className="truncate">
          <div className="truncate font-medium">{p.model_name}</div>
          {p.brand && <div className="truncate text-xs text-muted-foreground">{p.brand}</div>}
        </div>
      );
    case "category":
      return p.category;
    case "color":
      return p.color ?? "—";
    case "size":
      return p.size ?? "—";
    case "mrp":
      return <span className="tabular-nums">₹{Number(p.mrp).toFixed(2)}</span>;
    case "status":
      return p.is_active ? (
        <Badge variant="default" className="bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-400">Active</Badge>
      ) : (
        <Badge variant="secondary">Inactive</Badge>
      );
    case "actions":
      return (
        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
          <Button size="icon" variant="ghost" className="h-7 w-7" onClick={actions.onEdit} title="Edit">
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button size="icon" variant="ghost" className="h-7 w-7" onClick={actions.onDuplicate} title="Duplicate">
            <Copy className="h-3.5 w-3.5" />
          </Button>
          <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive hover:text-destructive" onClick={actions.onDelete} title="Delete">
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      );
  }
}

function DetailPanel({ product }: { product: ProductRow | null }) {
  if (!product) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-muted-foreground">
        <Package className="h-10 w-10 opacity-40" />
        <div className="text-sm">Select a product to see details.</div>
      </div>
    );
  }
  const fmt = (d: string) => new Date(d).toLocaleString();
  return (
    <ScrollArea className="h-full">
      <div className="space-y-4 p-4">
        <div>
          <div className="text-xs uppercase tracking-wide text-muted-foreground">Product</div>
          <div className="text-lg font-semibold">{product.model_name}</div>
          <div className="font-mono text-xs text-muted-foreground">{product.product_code}</div>
        </div>

        <div className="rounded-md border bg-muted/30 p-3">
          <div className="mb-1 text-xs uppercase tracking-wide text-muted-foreground">Barcode</div>
          <div className="font-mono text-base tracking-wider">{product.barcode}</div>
          <div className="mt-2 flex h-10 items-center justify-center gap-0.5 rounded bg-background px-2">
            {product.barcode.split("").map((ch, i) => (
              <span key={i} className={cn("h-full", (ch.charCodeAt(0) + i) % 2 === 0 ? "w-0.5 bg-foreground" : "w-px bg-foreground/60")} />
            ))}
          </div>
          <div className="mt-1 text-center text-[10px] text-muted-foreground">Preview (visual designer in Build 03)</div>
        </div>

        <Separator />

        <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
          <Field label="Category" value={product.category} />
          <Field label="Brand" value={product.brand} />
          <Field label="Color" value={product.color} />
          <Field label="Size" value={product.size} />
          <Field label="Model No." value={product.model_number} />
          <Field label="HSN" value={product.hsn_code} />
          <Field label="Weight" value={product.weight != null ? `${product.weight} kg` : null} />
          <Field label="Origin" value={product.country_of_origin} />
        </dl>

        <Separator />

        <dl className="grid grid-cols-3 gap-x-3 gap-y-2 text-sm">
          <Field label="MRP" value={`₹${Number(product.mrp).toFixed(2)}`} />
          <Field label="Selling" value={product.selling_price != null ? `₹${Number(product.selling_price).toFixed(2)}` : null} />
          <Field label="Cost" value={product.cost_price != null ? `₹${Number(product.cost_price).toFixed(2)}` : null} />
        </dl>

        {product.description && (
          <>
            <Separator />
            <div>
              <div className="mb-1 text-xs uppercase tracking-wide text-muted-foreground">Description</div>
              <div className="whitespace-pre-wrap text-sm">{product.description}</div>
            </div>
          </>
        )}

        <Separator />

        <div className="space-y-1 text-xs text-muted-foreground">
          <div>Status: {product.is_active ? <span className="text-emerald-600 dark:text-emerald-400">Active</span> : "Inactive"}</div>
          <div>Created: {fmt(product.created_at)}</div>
          <div>Updated: {fmt(product.updated_at)}</div>
        </div>
      </div>
    </ScrollArea>
  );
}

function Field({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value || "—"}</dd>
    </div>
  );
}
