import { createFileRoute, redirect, Outlet, Link, useRouterState, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  LayoutDashboard,
  Package,
  PenTool,
  Printer,
  Settings as SettingsIcon,
  Bell,
  LogOut,
  Database,
  ScanBarcode,
  Search,
  User as UserIcon,
  LayoutGrid,
  Crosshair,
  SlidersHorizontal,
} from "lucide-react";
import { toast } from "sonner";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/auth" });
    return { user: data.user };
  },
  component: AuthenticatedLayout,
});

type NavItem = {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  enabled: boolean;
  build?: string;
};

const NAV: NavItem[] = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, enabled: true },
  { to: "/products", label: "Products", icon: Package, enabled: true },
  { to: "/templates", label: "Label Designer", icon: PenTool, enabled: true },
  { to: "/label-sheets", label: "Label Sheets", icon: LayoutGrid, enabled: true },
  { to: "/print", label: "Print", icon: Printer, enabled: true },
  { to: "/print-alignment", label: "Print Alignment", icon: Crosshair, enabled: true },
  { to: "/printer-compensation", label: "Printer Compensation", icon: SlidersHorizontal, enabled: true },
  { to: "/settings", label: "Settings", icon: SettingsIcon, enabled: true },
];


function AuthenticatedLayout() {
  const { user } = Route.useRouteContext();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [now, setNow] = useState(() => new Date());
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key === "/") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const profileQ = useQuery({
    queryKey: ["profile", user.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("full_name, email, role")
        .eq("id", user.id)
        .maybeSingle();
      if (error) throw error;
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

  const settingsQ = useQuery({
    queryKey: ["application_settings"],
    queryFn: async () => {
      const { data } = await supabase
        .from("application_settings")
        .select("company_name, company_logo")
        .limit(1)
        .maybeSingle();
      return data;
    },
  });

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    toast.success("Signed out");
    navigate({ to: "/auth", replace: true });
  }

  const displayName = profileQ.data?.full_name || user.email?.split("@")[0] || "User";
  const companyName = settingsQ.data?.company_name || "LabelForge";
  const version = "v1.0.0";

  return (
    <div className="h-screen w-full flex flex-col bg-slate-50 text-slate-900 overflow-hidden">
      {/* HEADER */}
      <header className="h-14 shrink-0 border-b border-slate-200 bg-white flex items-center px-4 gap-4 shadow-sm">
        <Link to="/dashboard" className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-md bg-primary flex items-center justify-center">
            <ScanBarcode className="h-5 w-5 text-primary-foreground" />
          </div>
          <div className="leading-tight">
            <div className="text-sm font-semibold">LabelForge</div>
            <div className="text-[10px] text-muted-foreground">{companyName}</div>
          </div>
        </Link>

        <button
          onClick={() => setPaletteOpen(true)}
          className="ml-4 hidden md:flex items-center gap-2 h-8 px-3 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs text-muted-foreground w-72"
        >
          <Search className="h-3.5 w-3.5" />
          <span>Search or jump to…</span>
          <kbd className="ml-auto text-[10px] bg-white border border-slate-200 rounded px-1.5 py-0.5">
            Ctrl+/
          </kbd>
        </button>

        <div className="ml-auto flex items-center gap-1">
          <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Notifications">
            <Bell className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            aria-label="Settings"
            onClick={() => toast.info("Settings will be available after a later build.")}
          >
            <SettingsIcon className="h-4 w-4" />
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="h-8 gap-2 px-2">
                <div className="h-6 w-6 rounded-full bg-primary/10 flex items-center justify-center">
                  <UserIcon className="h-3.5 w-3.5 text-primary" />
                </div>
                <span className="text-sm font-medium">{displayName}</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>
                <div className="text-sm">{displayName}</div>
                <div className="text-xs text-muted-foreground">{user.email}</div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={signOut} className="text-destructive">
                <LogOut className="mr-2 h-4 w-4" /> Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {/* MAIN */}
      <div className="flex-1 min-h-0 flex">
        <AppSidebar />
        <main className="flex-1 min-w-0 overflow-auto">
          <Outlet />
        </main>
      </div>

      {/* STATUS BAR */}
      <footer className="h-7 shrink-0 border-t border-slate-200 bg-slate-900 text-slate-300 text-[11px] flex items-center px-3 gap-4">
        <div className="flex items-center gap-1.5">
          <Database className="h-3 w-3" />
          <span>Database:</span>
          <Badge
            variant="outline"
            className={cn(
              "h-4 px-1.5 text-[10px] border-0",
              dbHealth.data
                ? "bg-emerald-500/20 text-emerald-300"
                : "bg-red-500/20 text-red-300",
            )}
          >
            {dbHealth.isLoading ? "…" : dbHealth.data ? "Connected" : "Disconnected"}
          </Badge>
        </div>
        <div className="flex items-center gap-1.5">
          <UserIcon className="h-3 w-3" />
          <span>{displayName}</span>
        </div>
        <div className="ml-auto flex items-center gap-4">
          <span>LabelForge {version}</span>
          <span className="tabular-nums">{now.toLocaleTimeString()}</span>
        </div>
      </footer>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </div>
  );
}

function AppSidebar() {
  const pathname = useRouterState({ select: (r) => r.location.pathname });
  return (
    <aside className="w-56 shrink-0 border-r border-slate-200 bg-white flex flex-col">
      <nav className="p-2 flex-1">
        {NAV.map((item) => {
          const active = pathname.startsWith(item.to);
          const Icon = item.icon;
          const content = (
            <div
              className={cn(
                "flex items-center gap-2.5 px-3 py-2 rounded-md text-sm transition-colors",
                active
                  ? "bg-primary text-primary-foreground font-medium"
                  : "text-slate-600 hover:bg-slate-100",
                !item.enabled && "opacity-60 cursor-not-allowed",
              )}
            >
              <Icon className="h-4 w-4" />
              <span className="flex-1">{item.label}</span>
              {!item.enabled && (
                <span className="text-[9px] uppercase tracking-wide text-slate-400">
                  Soon
                </span>
              )}
            </div>
          );
          if (!item.enabled) {
            return (
              <button
                key={item.to}
                className="w-full text-left"
                onClick={() =>
                  toast.info(
                    `${item.label} will be available after ${item.build} is completed.`,
                  )
                }
              >
                {content}
              </button>
            );
          }
          return (
            <Link key={item.to} to={item.to}>
              {content}
            </Link>
          );
        })}
      </nav>
      <div className="p-3 text-[10px] text-slate-400 border-t border-slate-100">
        Build 01 — Foundation
      </div>
    </aside>
  );
}

function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const navigate = useNavigate();
  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder="Type a command or search…" />
      <CommandList>
        <CommandEmpty>No results found.</CommandEmpty>
        <CommandGroup heading="Navigation">
          <CommandItem
            onSelect={() => {
              onOpenChange(false);
              navigate({ to: "/dashboard" });
            }}
          >
            <LayoutDashboard className="mr-2 h-4 w-4" /> Dashboard
          </CommandItem>
          <CommandItem
            onSelect={() => {
              onOpenChange(false);
              navigate({ to: "/products" });
            }}
          >
            <Package className="mr-2 h-4 w-4" /> Products
          </CommandItem>
          <CommandItem
            onSelect={() => {
              onOpenChange(false);
              navigate({ to: "/templates" });
            }}
          >
            <PenTool className="mr-2 h-4 w-4" /> Label Designer
          </CommandItem>
          <CommandItem
            onSelect={() => {
              onOpenChange(false);
              navigate({ to: "/label-sheets" });
            }}
          >
            <LayoutGrid className="mr-2 h-4 w-4" /> Label Sheets
          </CommandItem>
          <CommandItem
            onSelect={() => {
              onOpenChange(false);
              navigate({ to: "/print" });
            }}
          >
            <Printer className="mr-2 h-4 w-4" /> Print
          </CommandItem>
        </CommandGroup>
        <CommandGroup heading="Coming soon">
          {NAV.filter((n) => !n.enabled).map((n) => (
            <CommandItem
              key={n.to}
              onSelect={() => {
                onOpenChange(false);
                toast.info(`${n.label} will be available after ${n.build}.`);
              }}
            >
              <n.icon className="mr-2 h-4 w-4" /> {n.label}
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
