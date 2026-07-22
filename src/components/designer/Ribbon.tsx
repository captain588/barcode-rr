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
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignStartVertical,
  AlignCenterVertical,
  AlignEndVertical,
  AlignHorizontalDistributeCenter,
  AlignVerticalDistributeCenter,
  Group as GroupIcon,
  Ungroup,
  Paintbrush,
  Droplet,
  Maximize2,
  Scan,
  type LucideIcon,
} from "lucide-react";

type Props = {
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomReset: () => void;
  onZoomFit?: () => void;
  onZoomSelection?: () => void;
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
  onAlign?: (edge: "left" | "right" | "hcenter" | "top" | "bottom" | "vcenter") => void;
  onDistribute?: (axis: "h" | "v") => void;
  onGroup?: () => void;
  onUngroup?: () => void;
  onCopyStyle?: () => void;
  onPasteStyle?: () => void;
  saving?: boolean;
  dirty?: boolean;
};

const TABS = ["File", "Edit", "View", "Insert", "Arrange"] as const;

export function Ribbon({
  zoom,
  onZoomIn,
  onZoomOut,
  onZoomReset,
  onZoomFit,
  onZoomSelection,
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
  onAlign,
  onDistribute,
  onGroup,
  onUngroup,
  onCopyStyle,
  onPasteStyle,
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
        <div className="flex items-center gap-1 px-2 py-1.5 border-t border-slate-200 overflow-x-auto">
          <Group>
            <RibBtn icon={FilePlus2} label="New" onClick={onBack} />
            <RibBtn icon={FolderOpen} label="Open" onClick={onBack} />
            <RibBtn icon={Save} label={saving ? "Saving…" : dirty ? "Save*" : "Save"} onClick={onSave} disabled={saving} />
          </Group>
          <Sep />
          <Group>
            <RibBtn icon={Undo2} label="Undo" onClick={onUndo} />
            <RibBtn icon={Redo2} label="Redo" onClick={onRedo} />
          </Group>
          <Sep />
          <Group>
            <RibBtn icon={Copy} label="Copy" onClick={onCopy} />
            <RibBtn icon={ClipboardPaste} label="Paste" onClick={onPaste} />
            <RibBtn icon={Trash2} label="Delete" onClick={onDelete} />
          </Group>
          <Sep />
          <Group>
            <RibBtn icon={AlignLeft} label="Left" hint="Align Left" onClick={() => onAlign?.("left")} />
            <RibBtn icon={AlignCenter} label="H Center" hint="Align Horizontal Center" onClick={() => onAlign?.("hcenter")} />
            <RibBtn icon={AlignRight} label="Right" hint="Align Right" onClick={() => onAlign?.("right")} />
            <RibBtn icon={AlignStartVertical} label="Top" hint="Align Top" onClick={() => onAlign?.("top")} />
            <RibBtn icon={AlignCenterVertical} label="V Center" hint="Align Vertical Center" onClick={() => onAlign?.("vcenter")} />
            <RibBtn icon={AlignEndVertical} label="Bottom" hint="Align Bottom" onClick={() => onAlign?.("bottom")} />
          </Group>
          <Sep />
          <Group>
            <RibBtn icon={AlignHorizontalDistributeCenter} label="Dist H" hint="Distribute Horizontally" onClick={() => onDistribute?.("h")} />
            <RibBtn icon={AlignVerticalDistributeCenter} label="Dist V" hint="Distribute Vertically" onClick={() => onDistribute?.("v")} />
          </Group>
          <Sep />
          <Group>
            <RibBtn icon={GroupIcon} label="Group" hint="Group (Ctrl+G)" onClick={onGroup} />
            <RibBtn icon={Ungroup} label="Ungroup" hint="Ungroup (Ctrl+Shift+G)" onClick={onUngroup} />
          </Group>
          <Sep />
          <Group>
            <RibBtn icon={Paintbrush} label="Copy Style" onClick={onCopyStyle} />
            <RibBtn icon={Droplet} label="Paste Style" onClick={onPasteStyle} />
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
            <RibBtn icon={Maximize2} label="Fit" hint="Zoom to Fit" onClick={onZoomFit} />
            <RibBtn icon={Scan} label="Selection" hint="Zoom to Selection" onClick={onZoomSelection} />
          </Group>
          <Sep />
          <Group>
            <RibToggle icon={Grid3x3} label="Grid" pressed={grid} onPressedChange={onToggleGrid} />
            <RibToggle icon={Magnet} label="Snap" pressed={snap} onPressedChange={onToggleSnap} />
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
            <span className="mt-0.5 whitespace-nowrap">{label}</span>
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
