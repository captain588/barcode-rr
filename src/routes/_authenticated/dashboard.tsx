import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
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
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: DashboardPage,
  head: () => ({
    meta: [
      { title: "Dashboard — LabelForge" },
      { name: "description", content: "Overview of products, templates, print jobs and system status." },
    ],
  }),
});

function DashboardPage() {
  const { user } = Route.useRouteContext();
  const navigate = useNavigate();

  const profileQ = useQuery({
    queryKey: ["profile", user.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("profiles")
        .select("full_name, email, role, created_at")
        .eq("id", user.id)
        .maybeSingle();
      return data;
    },
  });

  const dbHealth = useQuery({
    queryKey: ["db-health"],
    queryFn: async () => {
      const { error } = await supabase.from("application_settings").select("id").limit(1);
      return !error;
    },
    refetchInterval: 30_000,
  });

  const displayName = profileQ.data?.full_name || user.email?.split("@")[0] || "User";
  const lastLogin = user.last_sign_in_at ? new Date(user.last_sign_in_at) : null;

  const notAvailable = (label: string, build: string) =>
    toast.info(`${label} will be available after ${build}.`);

  return (
    <div className="p-6 max-w-[1400px] mx-auto space-y-6">
      <div className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Welcome back, {displayName}</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Here's what's happening in your label printing workspace.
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

      {/* Stat cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard icon={Package} label="Total Products" value="0" tone="blue" />
        <StatCard icon={FileStack} label="Total Templates" value="0" tone="purple" />
        <StatCard icon={Printer} label="Today's Print Jobs" value="0" tone="amber" />
        <StatCard
          icon={Printer}
          label="Printer Status"
          value="No Printer"
          badge={{ text: "Not configured", variant: "secondary" }}
          tone="slate"
        />
        <StatCard
          icon={Database}
          label="Database"
          loading={dbHealth.isLoading}
          value={dbHealth.data ? "Connected" : "Disconnected"}
          badge={
            dbHealth.data
              ? { text: "Healthy", variant: "default" }
              : { text: "Offline", variant: "destructive" }
          }
          tone={dbHealth.data ? "emerald" : "red"}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Quick Actions */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Quick actions</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <QuickAction
              icon={Plus}
              label="Add Product"
              hint="Create master product data"
              onClick={() => notAvailable("Add Product", "Build 02")}
            />
            <QuickAction
              icon={PenTool}
              label="Open Designer"
              hint="Design label templates"
              onClick={() => notAvailable("Open Designer", "Build 03")}
            />
            <QuickAction
              icon={Printer}
              label="Print Labels"
              hint="Send to printer"
              onClick={() => notAvailable("Print Labels", "Build 04")}
            />
          </CardContent>
        </Card>

        {/* System Health */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Activity className="h-4 w-4" /> System health
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <HealthRow
              label="Database"
              ok={!!dbHealth.data}
              value={dbHealth.data ? "Connected" : "Disconnected"}
            />
            <HealthRow label="Logged user" ok value={displayName} />
            <HealthRow label="Application version" ok value="v1.0.0" />
            <HealthRow
              label="Last login"
              ok
              value={lastLogin ? lastLogin.toLocaleString() : "—"}
            />
          </CardContent>
        </Card>
      </div>

      {/* Recent activity */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Recent activity</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center justify-center py-10 text-center">
            <div className="h-12 w-12 rounded-full bg-slate-100 flex items-center justify-center mb-3">
              <Activity className="h-6 w-6 text-slate-400" />
            </div>
            <div className="text-sm font-medium">No activity yet.</div>
            <p className="text-xs text-muted-foreground mt-1 max-w-sm">
              Your recent print jobs, product changes and label designs will appear here.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

const TONE: Record<string, string> = {
  blue: "bg-blue-50 text-blue-600",
  purple: "bg-purple-50 text-purple-600",
  amber: "bg-amber-50 text-amber-600",
  slate: "bg-slate-100 text-slate-600",
  emerald: "bg-emerald-50 text-emerald-600",
  red: "bg-red-50 text-red-600",
};

function StatCard({
  icon: Icon,
  label,
  value,
  tone = "slate",
  badge,
  loading,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  tone?: keyof typeof TONE;
  badge?: { text: string; variant: "default" | "secondary" | "destructive" };
  loading?: boolean;
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-start justify-between">
          <div className={`h-9 w-9 rounded-md flex items-center justify-center ${TONE[tone]}`}>
            <Icon className="h-4.5 w-4.5" />
          </div>
          {badge && !loading && (
            <Badge variant={badge.variant} className="text-[10px]">
              {badge.text}
            </Badge>
          )}
        </div>
        <div className="mt-3 text-xs text-muted-foreground uppercase tracking-wide">{label}</div>
        {loading ? (
          <Skeleton className="h-7 w-20 mt-1" />
        ) : (
          <div className="text-2xl font-bold mt-0.5">{value}</div>
        )}
      </CardContent>
    </Card>
  );
}

function QuickAction({
  icon: Icon,
  label,
  hint,
  onClick,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  hint: string;
  onClick: () => void;
}) {
  return (
    <Button
      variant="outline"
      onClick={onClick}
      className="h-auto py-4 px-3 justify-start text-left flex-col items-start gap-1"
    >
      <div className="flex items-center gap-2 w-full">
        <Icon className="h-4 w-4 text-primary" />
        <span className="font-medium">{label}</span>
      </div>
      <span className="text-[11px] text-muted-foreground font-normal">{hint}</span>
    </Button>
  );
}

function HealthRow({ label, ok, value }: { label: string; ok: boolean; value: string }) {
  return (
    <div className="flex items-center justify-between border-b border-slate-100 pb-2 last:border-0">
      <div className="flex items-center gap-2 text-muted-foreground">
        {ok ? (
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
        ) : (
          <XCircle className="h-3.5 w-3.5 text-red-500" />
        )}
        {label}
      </div>
      <div className="font-medium text-sm truncate max-w-[60%] text-right">{value}</div>
    </div>
  );
}
