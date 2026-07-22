import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Toggle } from "@/components/ui/toggle";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  FilePlus2,
  FolderOpen,
  Save,
  Undo2,
  Redo2,
  Copy,
  ClipboardPaste,
  Trash2,
  ZoomIn,
  ZoomOut,
  Percent,
  Grid3x3,
  Magnet,
  Eye,
  type LucideIcon,
} from "lucide-react";

type Props = {
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomReset: () => void;
  grid: boolean;
  snap: boolean;
  onToggleGrid: (v: boolean) => void;
  onToggleSnap: (v: boolean) => void;
  onBack: () => void;
  onSave?: () => void;
  onUndo?: () => void;
  onRedo?: () => void;
  onCopy?: () => void;
  onPaste?: () => void;
  onDelete?: () => void;
  saving?: boolean;
  dirty?: boolean;
};

const TABS = ["File", "Edit", "View", "Insert", "Arrange"] as const;

export function Ribbon({
  zoom,
  onZoomIn,
  onZoomOut,
  onZoomReset,
  grid,
  snap,
  onToggleGrid,
  onToggleSnap,
  onBack,
  onSave,
  onUndo,
  onRedo,
  onCopy,
  onPaste,
  onDelete,
  saving,
  dirty,
}: Props) {
  return (
    <TooltipProvider delayDuration={150}>
      <div className="border-b border-slate-200 bg-gradient-to-b from-white to-slate-50">
        {/* Tabs */}
        <div className="flex items-center gap-1 px-2 pt-1 text-xs">
          {TABS.map((t, i) => (
            <button
              key={t}
              className={
                "px-3 py-1 rounded-t-md border-t border-l border-r " +
                (i === 0
                  ? "bg-white border-slate-200 text-slate-900 font-medium"
                  : "border-transparent text-slate-500 hover:text-slate-800")
              }
            >
              {t}
            </button>
          ))}
        </div>

        {/* Toolbar */}
        <div className="flex items-center gap-1 px-2 py-1.5 border-t border-slate-200">
          <Group>
            <RibBtn icon={FilePlus2} label="New" onClick={onBack} />
            <RibBtn icon={FolderOpen} label="Open" onClick={onBack} />
            <RibBtn icon={Save} label="Save" disabled hint="Available in Build 04B" />
          </Group>
          <Sep />
          <Group>
            <RibBtn icon={Undo2} label="Undo" disabled hint="Build 04B" />
            <RibBtn icon={Redo2} label="Redo" disabled hint="Build 04B" />
          </Group>
          <Sep />
          <Group>
            <RibBtn icon={Copy} label="Copy" disabled hint="Build 04B" />
            <RibBtn icon={ClipboardPaste} label="Paste" disabled hint="Build 04B" />
            <RibBtn icon={Trash2} label="Delete" disabled hint="Build 04B" />
          </Group>
          <Sep />
          <Group>
            <RibBtn icon={ZoomOut} label="Zoom Out" onClick={onZoomOut} />
            <button
              onClick={onZoomReset}
              className="h-8 min-w-14 px-2 rounded-md text-xs font-mono hover:bg-slate-100 border border-transparent hover:border-slate-200 flex items-center justify-center gap-1"
              title="Reset zoom to 100%"
            >
              <Percent className="h-3 w-3" />
              {Math.round(zoom * 100)}
            </button>
            <RibBtn icon={ZoomIn} label="Zoom In" onClick={onZoomIn} />
          </Group>
          <Sep />
          <Group>
            <RibToggle
              icon={Grid3x3}
              label="Grid"
              pressed={grid}
              onPressedChange={onToggleGrid}
            />
            <RibToggle
              icon={Magnet}
              label="Snap"
              pressed={snap}
              onPressedChange={onToggleSnap}
            />
          </Group>
          <Sep />
          <Group>
            <RibBtn icon={Eye} label="Preview" disabled hint="Available in Print build" />
          </Group>
        </div>
      </div>
    </TooltipProvider>
  );
}

function Group({ children }: { children: React.ReactNode }) {
  return <div className="flex items-center gap-0.5">{children}</div>;
}
function Sep() {
  return <Separator orientation="vertical" className="h-8 mx-1" />;
}

function RibBtn({
  icon: Icon,
  label,
  onClick,
  disabled,
  hint,
}: {
  icon: LucideIcon;
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  hint?: string;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span>
          <Button
            size="sm"
            variant="ghost"
            className="h-8 px-2 flex flex-col items-center justify-center gap-0 text-[10px] leading-none font-normal"
            onClick={onClick}
            disabled={disabled}
          >
            <Icon className="h-4 w-4" />
            <span className="mt-0.5">{label}</span>
          </Button>
        </span>
      </TooltipTrigger>
      <TooltipContent side="bottom">{hint ?? label}</TooltipContent>
    </Tooltip>
  );
}

function RibToggle({
  icon: Icon,
  label,
  pressed,
  onPressedChange,
}: {
  icon: LucideIcon;
  label: string;
  pressed: boolean;
  onPressedChange: (v: boolean) => void;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Toggle
          size="sm"
          pressed={pressed}
          onPressedChange={onPressedChange}
          className="h-8 px-2 flex flex-col items-center justify-center gap-0 text-[10px] leading-none data-[state=on]:bg-primary/10 data-[state=on]:text-primary"
        >
          <Icon className="h-4 w-4" />
          <span className="mt-0.5">{label}</span>
        </Toggle>
      </TooltipTrigger>
      <TooltipContent side="bottom">
        {label} {pressed ? "on" : "off"}
      </TooltipContent>
    </Tooltip>
  );
}
