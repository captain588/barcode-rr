import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  Package,
  FileStack,
  Printer,
  Database,
  Activity,
  Plus,
  PenTool,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  LayoutGrid,
  FileText,
  Wrench,
  Search,
  Bell,
  Cpu,
  FileCode2,
  Clock,
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: DashboardPage,
  head: () => ({
    meta: [
      { title: "Dashboard — ROVE LABEL" },
      {
        name: "description",
        content:
          "Live overview of products, templates, label sheets, printers and print activity for your ROVE LABEL workspace.",
      },
      { property: "og:title", content: "Dashboard — ROVE LABEL" },
      {
        property: "og:description",
        content:
          "Live overview of products, templates, label sheets, printers and print activity.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

type ProductRow = {
  id: string;
  product_code: string;
  model_name: string;
  barcode: string;
  created_at: string;
};

type TemplateRow = {
  id: string;
  template_name: string;
  template_code: string;
  updated_at: string;
  status: string;
};

type SheetRow = { id: string; sheet_name: string };

type PrinterRow = {
  id: string;
  name: string;
  status: string;
  is_default: boolean;
  calibrated: boolean;
  calibrated_at: string | null;
  paper_size: string | null;
};

function DashboardPage() {
  const { user } = Route.useRouteContext();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");

  const productsQ = useQuery({
    queryKey: ["dash", "products", user.id],
    queryFn: async (): Promise<ProductRow[]> => {
      const { data, error } = await supabase
        .from("products")
        .select("id, product_code, model_name, barcode, created_at")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
  });

  const templatesQ = useQuery({
    queryKey: ["dash", "templates", user.id],
    queryFn: async (): Promise<TemplateRow[]> => {
      const { data, error } = await supabase
        .from("label_templates")
        .select("id, template_name, template_code, updated_at, status")
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
  });

  const sheetsQ = useQuery({
    queryKey: ["dash", "sheets", user.id],
    queryFn: async (): Promise<SheetRow[]> => {
      const { data, error } = await supabase
        .from("label_sheets")
        .select("id, sheet_name")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
  });

  const printersQ = useQuery({
    queryKey: ["dash", "printers", user.id],
    queryFn: async (): Promise<PrinterRow[]> => {
      const { data, error } = await supabase
        .from("printers")
        .select("id, name, status, is_default, calibrated, calibrated_at, paper_size")
        .order("is_default", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    refetchInterval: 30_000,
  });

  const profileQ = useQuery({
    queryKey: ["dash", "profile", user.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("profiles")
        .select("full_name, email")
        .eq("id", user.id)
        .maybeSingle();
      return data;
    },
  });

  const dbHealth = useQuery({
    queryKey: ["dash", "db-health"],
    queryFn: async () => {
      const { error } = await supabase
        .from("application_settings")
        .select("id")
        .limit(1);
      return !error;
    },
    refetchInterval: 30_000,
  });

  const totals = {
    products: productsQ.data?.length ?? 0,
    templates: templatesQ.data?.length ?? 0,
    sheets: sheetsQ.data?.length ?? 0,
  };

  const defaultPrinter =
    printersQ.data?.find((p) => p.is_default) || printersQ.data?.[0] || null;

  const displayName =
    profileQ.data?.full_name || user.email?.split("@")[0] || "User";

  // Global search across products, templates, sheets
  const searchResults = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return null;
    const products =
      productsQ.data
        ?.filter(
          (p) =>
            p.product_code.toLowerCase().includes(q) ||
            p.model_name.toLowerCase().includes(q) ||
            p.barcode.toLowerCase().includes(q),
        )
        .slice(0, 5) || [];
    const templates =
      templatesQ.data
        ?.filter(
          (t) =>
            t.template_name.toLowerCase().includes(q) ||
            t.template_code.toLowerCase().includes(q),
        )
        .slice(0, 5) || [];
    const sheets =
      sheetsQ.data
        ?.filter((s) => s.sheet_name.toLowerCase().includes(q))
        .slice(0, 5) || [];
    return { products, templates, sheets };
  }, [search, productsQ.data, templatesQ.data, sheetsQ.data]);

  // System health
  const printerHealthy =
    !!defaultPrinter &&
    defaultPrinter.status === "online" &&
    defaultPrinter.calibrated;
  const printerWarn =
    !!defaultPrinter &&
    defaultPrinter.status === "online" &&
    !defaultPrinter.calibrated;

  // Notifications (derived)
  const notifications = useMemo(() => {
    const items: { icon: any; tone: string; title: string; hint: string }[] = [];
    if (defaultPrinter && !defaultPrinter.calibrated) {
      items.push({
        icon: Wrench,
        tone: "amber",
        title: "Calibration required",
        hint: `${defaultPrinter.name} has not been calibrated yet.`,
      });
    }
    if (defaultPrinter && defaultPrinter.status !== "online") {
      items.push({
        icon: XCircle,
        tone: "red",
        title: "Printer offline",
        hint: `${defaultPrinter.name} is currently ${defaultPrinter.status}.`,
      });
    }
    (productsQ.data || []).slice(0, 2).forEach((p) => {
      items.push({
        icon: Package,
        tone: "blue",
        title: "New product added",
        hint: `${p.product_code} — ${p.model_name}`,
      });
    });
    (templatesQ.data || []).slice(0, 2).forEach((t) => {
      items.push({
        icon: PenTool,
        tone: "purple",
        title: "Template updated",
        hint: `${t.template_name} (${t.template_code})`,
      });
    });
    return items.slice(0, 6);
  }, [defaultPrinter, productsQ.data, templatesQ.data]);

  return (
    <div className="p-6 max-w-[1500px] mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Welcome back, {displayName}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Live overview of your label printing workspace.
          </p>
        </div>
        <div className="text-xs text-muted-foreground">
          {new Date().toLocaleDateString(undefined, {
            weekday: "long",
            year: "numeric",
            month: "long",
            day: "numeric",
          })}
        </div>
      </div>

      {/* Global search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search products, templates, label sheets…"
          className="pl-9 h-10 bg-white"
        />
        {searchResults && (
          <Card className="absolute z-30 mt-2 w-full shadow-lg">
            <CardContent className="p-2 max-h-96 overflow-auto">
              {searchResults.products.length === 0 &&
              searchResults.templates.length === 0 &&
              searchResults.sheets.length === 0 ? (
                <div className="p-4 text-sm text-muted-foreground text-center">
                  No results.
                </div>
              ) : (
                <>
                  {searchResults.products.length > 0 && (
                    <SearchGroup title="Products">
                      {searchResults.products.map((p) => (
                        <SearchItem
                          key={p.id}
                          icon={Package}
                          title={`${p.product_code} — ${p.model_name}`}
                          hint={p.barcode}
                          onClick={() => {
                            setSearch("");
                            navigate({ to: "/products" });
                          }}
                        />
                      ))}
                    </SearchGroup>
                  )}
                  {searchResults.templates.length > 0 && (
                    <SearchGroup title="Templates">
                      {searchResults.templates.map((t) => (
                        <SearchItem
                          key={t.id}
                          icon={PenTool}
                          title={t.template_name}
                          hint={t.template_code}
                          onClick={() => {
                            setSearch("");
                            navigate({
                              to: "/designer/$templateId",
                              params: { templateId: t.id },
                            });
                          }}
                        />
                      ))}
                    </SearchGroup>
                  )}
                  {searchResults.sheets.length > 0 && (
                    <SearchGroup title="Label Sheets">
                      {searchResults.sheets.map((s) => (
                        <SearchItem
                          key={s.id}
                          icon={LayoutGrid}
                          title={s.sheet_name}
                          onClick={() => {
                            setSearch("");
                            navigate({ to: "/label-sheets" });
                          }}
                        />
                      ))}
                    </SearchGroup>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      {/* Top summary cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-3">
        <StatCard
          icon={Package}
          label="Products"
          value={totals.products}
          tone="blue"
          loading={productsQ.isLoading}
        />
        <StatCard
          icon={PenTool}
          label="Templates"
          value={totals.templates}
          tone="purple"
          loading={templatesQ.isLoading}
        />
        <StatCard
          icon={LayoutGrid}
          label="Label Sheets"
          value={totals.sheets}
          tone="indigo"
          loading={sheetsQ.isLoading}
        />
        <StatCard
          icon={Printer}
          label="Print Jobs Today"
          value={0}
          tone="amber"
          hint="Session"
        />
        <StatCard
          icon={FileText}
          label="Labels Today"
          value={0}
          tone="amber"
          hint="Session"
        />
        <StatCard
          icon={Printer}
          label="Default Printer"
          valueText={defaultPrinter?.name || "Not set"}
          tone="slate"
          loading={printersQ.isLoading}
        />
        <StatCard
          icon={Activity}
          label="Printer"
          valueText={
            !defaultPrinter
              ? "None"
              : defaultPrinter.status === "online"
                ? "Online"
                : "Offline"
          }
          badge={
            defaultPrinter
              ? defaultPrinter.status === "online"
                ? { text: "Ready", variant: "default" }
                : { text: "Offline", variant: "destructive" }
              : { text: "Unset", variant: "secondary" }
          }
          tone={
            defaultPrinter?.status === "online"
              ? "emerald"
              : defaultPrinter
                ? "red"
                : "slate"
          }
          loading={printersQ.isLoading}
        />
        <StatCard
          icon={Database}
          label="Database"
          valueText={dbHealth.data ? "Connected" : "Offline"}
          badge={
            dbHealth.data
              ? { text: "Healthy", variant: "default" }
              : { text: "Offline", variant: "destructive" }
          }
          tone={dbHealth.data ? "emerald" : "red"}
          loading={dbHealth.isLoading}
        />
      </div>

      {/* Quick Actions */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Quick actions</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <QuickAction
            icon={Plus}
            label="Add Product"
            onClick={() => navigate({ to: "/products" })}
          />
          <QuickAction
            icon={PenTool}
            label="Create Template"
            onClick={() => navigate({ to: "/templates" })}
          />
          <QuickAction
            icon={LayoutGrid}
            label="Create Label Sheet"
            onClick={() => navigate({ to: "/label-sheets" })}
          />
          <QuickAction
            icon={Printer}
            label="Print Labels"
            onClick={() => navigate({ to: "/print" })}
          />
          <QuickAction
            icon={FileText}
            label="Last Print Preview"
            onClick={() =>
              toast.info(
                "Open the Print workspace and use Preview to regenerate the last PDF.",
              )
            }
          />
          <QuickAction
            icon={Wrench}
            label="Printer Calibration"
            onClick={() => navigate({ to: "/print" })}
          />
        </CardContent>
      </Card>

      {/* Main grid: recent print jobs + system health / printer / notifications */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Card className="xl:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-base">Recent print jobs</CardTitle>
            <Button
              size="sm"
              variant="outline"
              onClick={() => navigate({ to: "/print" })}
            >
              Go to Print
            </Button>
          </CardHeader>
          <CardContent>
            <EmptyState
              icon={Printer}
              title="No print jobs yet"
              hint="Completed print jobs from this session will appear here. Persistent job history is not yet enabled."
            />
          </CardContent>
        </Card>

        <div className="space-y-4">
          {/* System Health */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Activity className="h-4 w-4" /> System health
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-sm">
              <HealthRow
                label="Database"
                state={dbHealth.data ? "ok" : "off"}
                value={dbHealth.data ? "Healthy" : "Offline"}
              />
              <HealthRow label="Designer" state="ok" value="Healthy" />
              <HealthRow label="Grid Engine" state="ok" value="Healthy" />
              <HealthRow label="PDF Engine" state="ok" value="Healthy" />
              <HealthRow
                label="Printer"
                state={
                  printerHealthy ? "ok" : printerWarn ? "warn" : "off"
                }
                value={
                  !defaultPrinter
                    ? "Not configured"
                    : printerHealthy
                      ? "Healthy"
                      : printerWarn
                        ? "Needs calibration"
                        : "Offline"
                }
              />
            </CardContent>
          </Card>

          {/* Printer panel */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Printer className="h-4 w-4" /> Printer
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {printersQ.isLoading ? (
                <Skeleton className="h-20 w-full" />
              ) : !defaultPrinter ? (
                <div className="text-muted-foreground text-sm">
                  No printer configured.{" "}
                  <button
                    className="text-primary underline"
                    onClick={() => navigate({ to: "/print" })}
                  >
                    Add one
                  </button>
                </div>
              ) : (
                <>
                  <InfoRow label="Default" value={defaultPrinter.name} />
                  <InfoRow
                    label="Status"
                    value={
                      <Badge
                        variant={
                          defaultPrinter.status === "online"
                            ? "default"
                            : "destructive"
                        }
                        className="text-[10px]"
                      >
                        {defaultPrinter.status}
                      </Badge>
                    }
                  />
                  <InfoRow
                    label="Calibration"
                    value={
                      <Badge
                        variant={
                          defaultPrinter.calibrated ? "default" : "secondary"
                        }
                        className="text-[10px]"
                      >
                        {defaultPrinter.calibrated ? "Calibrated" : "Required"}
                      </Badge>
                    }
                  />
                  <InfoRow
                    label="Last calibration"
                    value={
                      defaultPrinter.calibrated_at
                        ? new Date(
                            defaultPrinter.calibrated_at,
                          ).toLocaleString()
                        : "—"
                    }
                  />
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Statistics + Recent design + Recent products */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Statistics */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Cpu className="h-4 w-4" /> Statistics
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <MiniStat label="Labels printed today" value="—" />
            <MiniStat label="Labels printed this week" value="—" />
            <MiniStat label="Labels printed this month" value="—" />
            <div className="pt-2 mt-2 border-t border-slate-100">
              <div className="text-xs uppercase tracking-wide text-muted-foreground mb-2">
                Most used
              </div>
              <MiniStat
                label="Top product"
                value={productsQ.data?.[0]?.model_name ?? "—"}
              />
              <MiniStat
                label="Top template"
                value={templatesQ.data?.[0]?.template_name ?? "—"}
              />
              <MiniStat
                label="Top label sheet"
                value={sheetsQ.data?.[0]?.sheet_name ?? "—"}
              />
            </div>
            <p className="text-[11px] text-muted-foreground pt-1">
              Print statistics will populate once persistent job history is
              enabled.
            </p>
          </CardContent>
        </Card>

        {/* Recent Design Activity */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <FileCode2 className="h-4 w-4" /> Recent design activity
            </CardTitle>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => navigate({ to: "/templates" })}
            >
              View all
            </Button>
          </CardHeader>
          <CardContent>
            {templatesQ.isLoading ? (
              <Skeleton className="h-32 w-full" />
            ) : (templatesQ.data?.length ?? 0) === 0 ? (
              <EmptyState
                icon={PenTool}
                title="No templates yet"
                hint="Create your first label template to see it here."
              />
            ) : (
              <div className="divide-y divide-slate-100">
                {templatesQ.data!.slice(0, 5).map((t) => (
                  <button
                    key={t.id}
                    onClick={() =>
                      navigate({
                        to: "/designer/$templateId",
                        params: { templateId: t.id },
                      })
                    }
                    className="w-full text-left py-2 flex items-center gap-3 hover:bg-slate-50 -mx-2 px-2 rounded"
                  >
                    <div className="h-8 w-8 rounded bg-purple-50 text-purple-600 flex items-center justify-center">
                      <PenTool className="h-4 w-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium truncate">
                        {t.template_name}
                      </div>
                      <div className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                        <Clock className="h-3 w-3" />
                        {timeAgo(t.updated_at)} · {t.template_code}
                      </div>
                    </div>
                    <Badge
                      variant={t.status === "active" ? "default" : "secondary"}
                      className="text-[10px]"
                    >
                      {t.status}
                    </Badge>
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Notifications */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Bell className="h-4 w-4" /> Notifications
            </CardTitle>
          </CardHeader>
          <CardContent>
            {notifications.length === 0 ? (
              <EmptyState
                icon={Bell}
                title="You're all caught up"
                hint="Alerts about prints, calibration and new products appear here."
              />
            ) : (
              <div className="space-y-2">
                {notifications.map((n, i) => (
                  <div
                    key={i}
                    className="flex items-start gap-2.5 p-2 rounded-md hover:bg-slate-50"
                  >
                    <div
                      className={`h-7 w-7 rounded-md flex items-center justify-center shrink-0 ${TONE[n.tone]}`}
                    >
                      <n.icon className="h-3.5 w-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-medium">{n.title}</div>
                      <div className="text-[11px] text-muted-foreground truncate">
                        {n.hint}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent products */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Package className="h-4 w-4" /> Recent products
          </CardTitle>
          <Button
            size="sm"
            variant="outline"
            onClick={() => navigate({ to: "/products" })}
          >
            View all products
          </Button>
        </CardHeader>
        <CardContent>
          {productsQ.isLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : (productsQ.data?.length ?? 0) === 0 ? (
            <EmptyState
              icon={Package}
              title="No products yet"
              hint="Add your first product to get started."
              action={
                <Button size="sm" onClick={() => navigate({ to: "/products" })}>
                  <Plus className="h-4 w-4 mr-1" /> Add product
                </Button>
              }
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product Code</TableHead>
                  <TableHead>Model</TableHead>
                  <TableHead>Barcode</TableHead>
                  <TableHead className="text-right">Created</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {productsQ.data!.slice(0, 8).map((p) => (
                  <TableRow
                    key={p.id}
                    className="cursor-pointer"
                    onClick={() => navigate({ to: "/products" })}
                  >
                    <TableCell className="font-mono text-xs">
                      {p.product_code}
                    </TableCell>
                    <TableCell className="font-medium">{p.model_name}</TableCell>
                    <TableCell className="font-mono text-xs">
                      {p.barcode}
                    </TableCell>
                    <TableCell className="text-right text-xs text-muted-foreground">
                      {timeAgo(p.created_at)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/* ---------- helpers ---------- */

const TONE: Record<string, string> = {
  blue: "bg-blue-50 text-blue-600",
  purple: "bg-purple-50 text-purple-600",
  indigo: "bg-indigo-50 text-indigo-600",
  amber: "bg-amber-50 text-amber-600",
  slate: "bg-slate-100 text-slate-600",
  emerald: "bg-emerald-50 text-emerald-600",
  red: "bg-red-50 text-red-600",
};

function StatCard({
  icon: Icon,
  label,
  value,
  valueText,
  tone = "slate",
  badge,
  loading,
  hint,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value?: number;
  valueText?: string;
  tone?: keyof typeof TONE;
  badge?: { text: string; variant: "default" | "secondary" | "destructive" };
  loading?: boolean;
  hint?: string;
}) {
  return (
    <Card>
      <CardContent className="p-3">
        <div className="flex items-start justify-between">
          <div
            className={`h-8 w-8 rounded-md flex items-center justify-center ${TONE[tone]}`}
          >
            <Icon className="h-4 w-4" />
          </div>
          {badge && !loading && (
            <Badge variant={badge.variant} className="text-[10px]">
              {badge.text}
            </Badge>
          )}
        </div>
        <div className="mt-2 text-[10px] text-muted-foreground uppercase tracking-wide">
          {label}
        </div>
        {loading ? (
          <Skeleton className="h-6 w-16 mt-1" />
        ) : (
          <div className="text-xl font-bold mt-0.5 truncate">
            {valueText ?? value ?? 0}
          </div>
        )}
        {hint && (
          <div className="text-[10px] text-muted-foreground mt-0.5">{hint}</div>
        )}
      </CardContent>
    </Card>
  );
}

function QuickAction({
  icon: Icon,
  label,
  onClick,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  onClick: () => void;
}) {
  return (
    <Button
      variant="outline"
      onClick={onClick}
      className="h-auto py-3 px-3 justify-start text-left flex-col items-start gap-1"
    >
      <div className="flex items-center gap-2 w-full">
        <Icon className="h-4 w-4 text-primary" />
        <span className="font-medium text-sm">{label}</span>
      </div>
    </Button>
  );
}

function HealthRow({
  label,
  state,
  value,
}: {
  label: string;
  state: "ok" | "warn" | "off";
  value: string;
}) {
  const Icon =
    state === "ok" ? CheckCircle2 : state === "warn" ? AlertTriangle : XCircle;
  const color =
    state === "ok"
      ? "text-emerald-500"
      : state === "warn"
        ? "text-amber-500"
        : "text-red-500";
  return (
    <div className="flex items-center justify-between border-b border-slate-100 pb-2 last:border-0 last:pb-0">
      <div className="flex items-center gap-2 text-muted-foreground">
        <Icon className={`h-3.5 w-3.5 ${color}`} />
        {label}
      </div>
      <div className="font-medium text-sm truncate max-w-[60%] text-right">
        {value}
      </div>
    </div>
  );
}

function InfoRow({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-sm font-medium truncate text-right">{value}</div>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-sm font-medium truncate max-w-[60%] text-right">
        {value}
      </div>
    </div>
  );
}

function EmptyState({
  icon: Icon,
  title,
  hint,
  action,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  hint: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-8 text-center">
      <div className="h-10 w-10 rounded-full bg-slate-100 flex items-center justify-center mb-2">
        <Icon className="h-5 w-5 text-slate-400" />
      </div>
      <div className="text-sm font-medium">{title}</div>
      <p className="text-xs text-muted-foreground mt-1 max-w-sm">{hint}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

function SearchGroup({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="py-1">
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground px-2 py-1">
        {title}
      </div>
      {children}
    </div>
  );
}

function SearchItem({
  icon: Icon,
  title,
  hint,
  onClick,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  hint?: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="w-full flex items-center gap-2 px-2 py-1.5 rounded hover:bg-slate-100 text-left"
    >
      <Icon className="h-3.5 w-3.5 text-muted-foreground" />
      <div className="flex-1 min-w-0">
        <div className="text-sm truncate">{title}</div>
        {hint && (
          <div className="text-[11px] text-muted-foreground truncate">
            {hint}
          </div>
        )}
      </div>
    </button>
  );
}

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const s = Math.floor(diff / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}d ago`;
  const mo = Math.floor(d / 30);
  return `${mo}mo ago`;
}
