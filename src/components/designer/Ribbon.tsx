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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
  DropdownMenuCheckboxItem,
} from "@/components/ui/dropdown-menu";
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
import { DYNAMIC_FIELDS } from "./sampleData";
import type { ObjectType } from "./types";

export type MenuActions = {
  // File
  onNew: () => void;
  onOpen: () => void;
  onSaveAs: () => void;
  onRename: () => void;
  onDuplicateTemplate: () => void;
  onExportTemplate: () => void;
  onImportTemplate: () => void;
  onTemplateProperties: () => void;
  recent: { id: string; name: string }[];
  onOpenRecent: (id: string) => void;
  onClose: () => void;
  onExit: () => void;
  // Edit
  onCut: () => void;
  onSelectAll: () => void;
  onFind: () => void;
  onReplaceDynamicField: () => void;
  onPreferences: () => void;
  // View
  onZoom100: () => void;
  onFitLabel: () => void;
  showRulers: boolean;
  onToggleRulers: (v: boolean) => void;
  showGuides: boolean;
  onToggleGuides: (v: boolean) => void;
  showProperties: boolean;
  onToggleProperties: (v: boolean) => void;
  showLayers: boolean;
  onToggleLayers: (v: boolean) => void;
  showStatusBar: boolean;
  onToggleStatusBar: (v: boolean) => void;
  // Insert
  onInsert: (type: ObjectType, opts?: { propsOverride?: Record<string, unknown>; name?: string }) => void;
  onInsertDynamic: (fieldKey: string) => void;
  // Data
  onSelectProduct: () => void;
  onRefreshProduct: () => void;
  onClearProduct: () => void;
  onManageFields: () => void;
  activeProductLabel: string | null;
  // Arrange
  onBringForward: () => void;
  onSendBackward: () => void;
  onBringToFront: () => void;
  onSendToBack: () => void;
  onLockToggle: () => void;
  onHideToggle: () => void;
  onRotate: (deg: number) => void;
};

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
  onDuplicate?: () => void;
  saving?: boolean;
  dirty?: boolean;
  menu?: MenuActions;
  selectionCount?: number;
  hasStyleClipboard?: boolean;
  alignToCanvas?: boolean;
  onToggleAlignToCanvas?: (v: boolean) => void;
};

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
  onDuplicate,
  saving,
  dirty,
  menu,
  selectionCount = 0,
  hasStyleClipboard = false,
  alignToCanvas = false,
  onToggleAlignToCanvas,
}: Props) {
  const hasSel = selectionCount > 0;
  const hasMulti = selectionCount > 1;
  const canDistribute = selectionCount >= 3;
  const canAlign = alignToCanvas ? hasSel : hasMulti || hasSel; // single obj aligns to canvas
  const canPasteStyle = hasSel && hasStyleClipboard;
  return (
    <TooltipProvider delayDuration={150}>
      <div className="border-b border-slate-200 bg-gradient-to-b from-white to-slate-50">
        {/* Menu tabs */}
        <div className="flex items-center gap-1 px-2 pt-1 text-xs">
          <MenuTab label="File" active>
            {menu && (
              <>
                <DropdownMenuItem onClick={menu.onNew}>
                  New Template <Sh k="Ctrl+N" />
                </DropdownMenuItem>
                <DropdownMenuItem onClick={menu.onOpen}>
                  Open Template <Sh k="Ctrl+O" />
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={onSave} disabled={saving}>
                  {saving ? "Saving…" : dirty ? "Save*" : "Save"} <Sh k="Ctrl+S" />
                </DropdownMenuItem>
                <DropdownMenuItem onClick={menu.onSaveAs}>
                  Save As <Sh k="Ctrl+Shift+S" />
                </DropdownMenuItem>
                <DropdownMenuItem onClick={menu.onRename}>Rename Template</DropdownMenuItem>
                <DropdownMenuItem onClick={menu.onDuplicateTemplate}>Duplicate Template</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={menu.onExportTemplate}>Export Template</DropdownMenuItem>
                <DropdownMenuItem onClick={menu.onImportTemplate}>Import Template</DropdownMenuItem>
                <DropdownMenuItem onClick={menu.onTemplateProperties}>Template Properties</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>Recent Templates</DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    {menu.recent.length === 0 && (
                      <DropdownMenuItem disabled>No recent templates</DropdownMenuItem>
                    )}
                    {menu.recent.map((r) => (
                      <DropdownMenuItem key={r.id} onClick={() => menu.onOpenRecent(r.id)}>
                        {r.name}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={menu.onClose}>Close Template</DropdownMenuItem>
                <DropdownMenuItem onClick={menu.onExit}>Exit Designer</DropdownMenuItem>
              </>
            )}
          </MenuTab>
          <MenuTab label="Edit">
            {menu && (
              <>
                <DropdownMenuItem onClick={onUndo}>Undo <Sh k="Ctrl+Z" /></DropdownMenuItem>
                <DropdownMenuItem onClick={onRedo}>Redo <Sh k="Ctrl+Y" /></DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={menu.onCut}>Cut <Sh k="Ctrl+X" /></DropdownMenuItem>
                <DropdownMenuItem onClick={onCopy}>Copy <Sh k="Ctrl+C" /></DropdownMenuItem>
                <DropdownMenuItem onClick={onPaste}>Paste <Sh k="Ctrl+V" /></DropdownMenuItem>
                <DropdownMenuItem onClick={onDuplicate}>Duplicate <Sh k="Ctrl+D" /></DropdownMenuItem>
                <DropdownMenuItem onClick={onDelete}>Delete <Sh k="Del" /></DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={menu.onSelectAll}>Select All <Sh k="Ctrl+A" /></DropdownMenuItem>
                <DropdownMenuItem onClick={menu.onFind}>Find Object <Sh k="Ctrl+F" /></DropdownMenuItem>
                <DropdownMenuItem onClick={menu.onReplaceDynamicField}>Replace Dynamic Field</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={menu.onPreferences}>Preferences</DropdownMenuItem>
              </>
            )}
          </MenuTab>
          <MenuTab label="View">
            {menu && (
              <>
                <DropdownMenuItem onClick={onZoomIn}>Zoom In</DropdownMenuItem>
                <DropdownMenuItem onClick={onZoomOut}>Zoom Out</DropdownMenuItem>
                <DropdownMenuItem onClick={menu.onZoom100}>100%</DropdownMenuItem>
                <DropdownMenuItem onClick={onZoomFit}>Fit Screen</DropdownMenuItem>
                <DropdownMenuItem onClick={menu.onFitLabel}>Fit Label</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuCheckboxItem checked={grid} onCheckedChange={onToggleGrid}>
                  Show Grid
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem checked={menu.showRulers} onCheckedChange={menu.onToggleRulers}>
                  Show Rulers
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem checked={menu.showGuides} onCheckedChange={menu.onToggleGuides}>
                  Show Guides
                </DropdownMenuCheckboxItem>
                <DropdownMenuSeparator />
                <DropdownMenuCheckboxItem checked={menu.showProperties} onCheckedChange={menu.onToggleProperties}>
                  Properties Panel
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem checked={menu.showLayers} onCheckedChange={menu.onToggleLayers}>
                  Layers Panel
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem checked={menu.showStatusBar} onCheckedChange={menu.onToggleStatusBar}>
                  Status Bar
                </DropdownMenuCheckboxItem>
                <DropdownMenuSeparator />
                <DropdownMenuCheckboxItem
                  checked={alignToCanvas}
                  onCheckedChange={(v) => onToggleAlignToCanvas?.(!!v)}
                >
                  Align relative to Canvas
                </DropdownMenuCheckboxItem>
              </>
            )}
          </MenuTab>
          <MenuTab label="Insert">
            {menu && (
              <>
                <DropdownMenuItem onClick={() => menu.onInsert("barcode")}>Barcode</DropdownMenuItem>
                <DropdownMenuItem onClick={() => menu.onInsert("qr")}>QR Code</DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() =>
                    menu.onInsert("qr", {
                      propsOverride: { value: "DATAMATRIX-SAMPLE", ecc: "M" },
                      name: "DataMatrix",
                    })
                  }
                >
                  DataMatrix
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() =>
                    menu.onInsert("barcode", {
                      propsOverride: { symbology: "CODE128", value: "PDF417-SAMPLE" },
                      name: "PDF417",
                    })
                  }
                >
                  PDF417
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => menu.onInsert("text")}>Static Text</DropdownMenuItem>
                <DropdownMenuItem onClick={() => menu.onInsert("dynamic")}>Dynamic Text</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => menu.onInsert("rect")}>Rectangle</DropdownMenuItem>
                <DropdownMenuItem onClick={() => menu.onInsert("circle")}>Circle</DropdownMenuItem>
                <DropdownMenuItem onClick={() => menu.onInsert("line")}>Line</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => menu.onInsert("image")}>Image</DropdownMenuItem>
                <DropdownMenuItem onClick={() => menu.onInsert("logo")}>Company Logo</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => menu.onInsertDynamic("date")}>Date</DropdownMenuItem>
                <DropdownMenuItem onClick={() => menu.onInsertDynamic("time")}>Time</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>Insert Dynamic Field</DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="max-h-80 overflow-auto">
                    {DYNAMIC_FIELDS.map((f) => (
                      <DropdownMenuItem key={f.key} onClick={() => menu.onInsertDynamic(f.key)}>
                        {f.label} <span className="ml-auto text-[10px] text-muted-foreground">{f.token}</span>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              </>
            )}
          </MenuTab>
          <MenuTab label="Data">
            {menu && (
              <>
                <DropdownMenuItem onClick={menu.onSelectProduct}>Select Product…</DropdownMenuItem>
                <DropdownMenuItem onClick={menu.onRefreshProduct} disabled={!menu.activeProductLabel}>
                  Refresh Product Data
                </DropdownMenuItem>
                <DropdownMenuItem onClick={menu.onClearProduct} disabled={!menu.activeProductLabel}>
                  Clear Product
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={menu.onManageFields}>Manage Dynamic Fields</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem disabled className="text-[11px] text-muted-foreground">
                  {menu.activeProductLabel ? `Active: ${menu.activeProductLabel}` : "No product selected"}
                </DropdownMenuItem>
              </>
            )}
          </MenuTab>
          <MenuTab label="Arrange">
            {menu && (
              <>
                <DropdownMenuItem onClick={menu.onBringForward} disabled={!hasSel}>Bring Forward</DropdownMenuItem>
                <DropdownMenuItem onClick={menu.onSendBackward} disabled={!hasSel}>Send Backward</DropdownMenuItem>
                <DropdownMenuItem onClick={menu.onBringToFront} disabled={!hasSel}>Bring To Front</DropdownMenuItem>
                <DropdownMenuItem onClick={menu.onSendToBack} disabled={!hasSel}>Send To Back</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => onAlign?.("left")} disabled={!canAlign}>Align Left <Sh k="Alt+←" /></DropdownMenuItem>
                <DropdownMenuItem onClick={() => onAlign?.("right")} disabled={!canAlign}>Align Right <Sh k="Alt+→" /></DropdownMenuItem>
                <DropdownMenuItem onClick={() => onAlign?.("top")} disabled={!canAlign}>Align Top <Sh k="Alt+↑" /></DropdownMenuItem>
                <DropdownMenuItem onClick={() => onAlign?.("bottom")} disabled={!canAlign}>Align Bottom <Sh k="Alt+↓" /></DropdownMenuItem>
                <DropdownMenuItem onClick={() => onAlign?.("hcenter")} disabled={!canAlign}>Center Horizontal</DropdownMenuItem>
                <DropdownMenuItem onClick={() => onAlign?.("vcenter")} disabled={!canAlign}>Center Vertical</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => onDistribute?.("h")} disabled={!canDistribute}>Distribute Horizontally</DropdownMenuItem>
                <DropdownMenuItem onClick={() => onDistribute?.("v")} disabled={!canDistribute}>Distribute Vertically</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={onGroup} disabled={!hasMulti}>Group <Sh k="Ctrl+G" /></DropdownMenuItem>
                <DropdownMenuItem onClick={onUngroup} disabled={!hasSel}>Ungroup <Sh k="Ctrl+Shift+G" /></DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={onCopyStyle} disabled={!hasSel}>Copy Style</DropdownMenuItem>
                <DropdownMenuItem onClick={onPasteStyle} disabled={!canPasteStyle}>Paste Style</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={menu.onLockToggle} disabled={!hasSel}>Lock / Unlock</DropdownMenuItem>
                <DropdownMenuItem onClick={menu.onHideToggle} disabled={!hasSel}>Hide / Show</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => menu.onRotate(90)} disabled={!hasSel}>Rotate 90°</DropdownMenuItem>
                <DropdownMenuItem onClick={() => menu.onRotate(180)} disabled={!hasSel}>Rotate 180°</DropdownMenuItem>
                <DropdownMenuItem onClick={() => menu.onRotate(270)} disabled={!hasSel}>Rotate 270°</DropdownMenuItem>
              </>
            )}
          </MenuTab>
        </div>

        {/* Toolbar */}
        <div className="flex items-center gap-1 px-2 py-1.5 border-t border-slate-200 overflow-x-auto">
          <Group>
            <RibBtn icon={FilePlus2} label="New" onClick={menu?.onNew ?? onBack} />
            <RibBtn icon={FolderOpen} label="Open" onClick={menu?.onOpen ?? onBack} />
            <RibBtn icon={Save} label={saving ? "Saving…" : dirty ? "Save*" : "Save"} onClick={onSave} disabled={saving} />
          </Group>
          <Sep />
          <Group>
            <RibBtn icon={Undo2} label="Undo" onClick={onUndo} />
            <RibBtn icon={Redo2} label="Redo" onClick={onRedo} />
          </Group>
          <Sep />
          <Group>
            <RibBtn icon={Copy} label="Copy" onClick={onCopy} disabled={!hasSel} />
            <RibBtn icon={ClipboardPaste} label="Paste" onClick={onPaste} />
            <RibBtn icon={Trash2} label="Delete" onClick={onDelete} disabled={!hasSel} />
          </Group>
          <Sep />
          <Group>
            <RibBtn icon={AlignLeft} label="Left" hint={`Align Left${alignToCanvas ? " (Canvas)" : ""} · Alt+←`} onClick={() => onAlign?.("left")} disabled={!canAlign} />
            <RibBtn icon={AlignCenter} label="H Center" hint="Align Horizontal Center" onClick={() => onAlign?.("hcenter")} disabled={!canAlign} />
            <RibBtn icon={AlignRight} label="Right" hint="Align Right · Alt+→" onClick={() => onAlign?.("right")} disabled={!canAlign} />
            <RibBtn icon={AlignStartVertical} label="Top" hint="Align Top · Alt+↑" onClick={() => onAlign?.("top")} disabled={!canAlign} />
            <RibBtn icon={AlignCenterVertical} label="V Center" hint="Align Vertical Center" onClick={() => onAlign?.("vcenter")} disabled={!canAlign} />
            <RibBtn icon={AlignEndVertical} label="Bottom" hint="Align Bottom · Alt+↓" onClick={() => onAlign?.("bottom")} disabled={!canAlign} />
          </Group>
          <Sep />
          <Group>
            <RibBtn icon={AlignHorizontalDistributeCenter} label="Dist H" hint="Distribute Horizontally (3+)" onClick={() => onDistribute?.("h")} disabled={!canDistribute} />
            <RibBtn icon={AlignVerticalDistributeCenter} label="Dist V" hint="Distribute Vertically (3+)" onClick={() => onDistribute?.("v")} disabled={!canDistribute} />
          </Group>
          <Sep />
          <Group>
            <RibBtn icon={GroupIcon} label="Group" hint="Group (Ctrl+G)" onClick={onGroup} disabled={!hasMulti} />
            <RibBtn icon={Ungroup} label="Ungroup" hint="Ungroup (Ctrl+Shift+G)" onClick={onUngroup} disabled={!hasSel} />
          </Group>
          <Sep />
          <Group>
            <RibBtn icon={Paintbrush} label="Copy Style" onClick={onCopyStyle} disabled={!hasSel} />
            <RibBtn icon={Droplet} label="Paste Style" onClick={onPasteStyle} disabled={!canPasteStyle} />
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

function MenuTab({
  label,
  active,
  children,
}: {
  label: string;
  active?: boolean;
  children: React.ReactNode;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          className={
            "px-3 py-1 rounded-t-md border-t border-l border-r " +
            (active
              ? "bg-white border-slate-200 text-slate-900 font-medium"
              : "border-transparent text-slate-500 hover:text-slate-800 hover:bg-white/60")
          }
        >
          {label}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60">
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Sh({ k }: { k: string }) {
  return <span className="ml-auto text-[10px] text-muted-foreground">{k}</span>;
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
