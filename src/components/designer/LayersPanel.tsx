import { useState } from "react";
import {
  Barcode,
  QrCode,
  Type,
  Braces,
  Image as ImageIcon,
  Sparkles,
  Square,
  Minus,
  Circle,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Copy,
  Trash2,
  Pencil,
  Layers,
  type LucideIcon,
} from "lucide-react";
import { useDesigner } from "./store";
import type { DesignObject, ObjectType } from "./types";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const ICONS: Record<ObjectType, LucideIcon> = {
  barcode: Barcode,
  qr: QrCode,
  text: Type,
  dynamic: Braces,
  image: ImageIcon,
  logo: Sparkles,
  rect: Square,
  line: Minus,
  circle: Circle,
};

export function LayersPanel() {
  const objects = useDesigner((s) => s.objects);
  const selectedIds = useDesigner((s) => s.selectedIds);
  const select = useDesigner((s) => s.select);
  const toggleLock = useDesigner((s) => s.toggleLock);
  const toggleVisible = useDesigner((s) => s.toggleVisible);
  const renameObject = useDesigner((s) => s.renameObject);
  const setLayerOrder = useDesigner((s) => s.setLayerOrder);
  const duplicateSelected = useDesigner((s) => s.duplicateSelected);
  const deleteSelected = useDesigner((s) => s.deleteSelected);

  const [editing, setEditing] = useState<string | null>(null);
  const [editVal, setEditVal] = useState("");
  const [dragId, setDragId] = useState<string | null>(null);

  // top layer displayed first
  const ordered = [...objects].sort((a, b) => b.layer - a.layer);

  function onDrop(targetId: string) {
    if (!dragId || dragId === targetId) return;
    const orderedTopFirst = ordered.map((o) => o.id);
    const from = orderedTopFirst.indexOf(dragId);
    const to = orderedTopFirst.indexOf(targetId);
    if (from < 0 || to < 0) return;
    orderedTopFirst.splice(from, 1);
    orderedTopFirst.splice(to, 0, dragId);
    // convert top-first -> bottom-first for store
    setLayerOrder([...orderedTopFirst].reverse());
    setDragId(null);
  }

  return (
    <div className="flex flex-col h-full">
      <div className="px-3 py-2 border-b border-slate-100 flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          <Layers className="h-3.5 w-3.5" /> Layers
        </div>
        <div className="flex items-center gap-1">
          <Button
            size="sm"
            variant="ghost"
            className="h-6 w-6 p-0"
            title="Duplicate"
            disabled={!selectedIds.length}
            onClick={duplicateSelected}
          >
            <Copy className="h-3 w-3" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-6 w-6 p-0 text-rose-600 hover:text-rose-700"
            title="Delete"
            disabled={!selectedIds.length}
            onClick={deleteSelected}
          >
            <Trash2 className="h-3 w-3" />
          </Button>
        </div>
      </div>
      <div className="flex-1 overflow-auto">
        {ordered.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            No objects yet. Draw on the canvas to add layers.
          </div>
        ) : (
          <ul className="py-1">
            {ordered.map((o) => (
              <LayerRow
                key={o.id}
                obj={o}
                selected={selectedIds.includes(o.id)}
                editing={editing === o.id}
                editVal={editVal}
                onEditStart={() => {
                  setEditing(o.id);
                  setEditVal(o.name ?? "");
                }}
                onEditChange={setEditVal}
                onEditCommit={() => {
                  if (editing) renameObject(editing, editVal.trim() || o.type);
                  setEditing(null);
                }}
                onEditCancel={() => setEditing(null)}
                onSelect={(e) => {
                  if (e.ctrlKey || e.metaKey) {
                    const has = selectedIds.includes(o.id);
                    select(has ? selectedIds.filter((x) => x !== o.id) : [...selectedIds, o.id]);
                  } else {
                    select([o.id]);
                  }
                }}
                onToggleLock={() => toggleLock(o.id)}
                onToggleVisible={() => toggleVisible(o.id)}
                onDragStart={() => setDragId(o.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => onDrop(o.id)}
              />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function LayerRow({
  obj,
  selected,
  editing,
  editVal,
  onEditStart,
  onEditChange,
  onEditCommit,
  onEditCancel,
  onSelect,
  onToggleLock,
  onToggleVisible,
  onDragStart,
  onDragOver,
  onDrop,
}: {
  obj: DesignObject;
  selected: boolean;
  editing: boolean;
  editVal: string;
  onEditStart: () => void;
  onEditChange: (v: string) => void;
  onEditCommit: () => void;
  onEditCancel: () => void;
  onSelect: (e: React.MouseEvent) => void;
  onToggleLock: () => void;
  onToggleVisible: () => void;
  onDragStart: () => void;
  onDragOver: (e: React.DragEvent) => void;
  onDrop: () => void;
}) {
  const Icon = ICONS[obj.type];
  return (
    <li
      draggable
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onClick={onSelect}
      className={cn(
        "group flex items-center gap-1.5 px-2 py-1 text-xs cursor-pointer border-l-2",
        selected
          ? "bg-primary/10 border-l-primary text-slate-900"
          : "border-l-transparent hover:bg-slate-50 text-slate-700",
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0 text-slate-500" />
      {editing ? (
        <Input
          autoFocus
          value={editVal}
          onChange={(e) => onEditChange(e.target.value)}
          onBlur={onEditCommit}
          onKeyDown={(e) => {
            if (e.key === "Enter") onEditCommit();
            else if (e.key === "Escape") onEditCancel();
          }}
          onClick={(e) => e.stopPropagation()}
          className="h-6 text-xs px-1 flex-1"
        />
      ) : (
        <button
          onDoubleClick={(e) => {
            e.stopPropagation();
            onEditStart();
          }}
          className="flex-1 truncate text-left"
          title={obj.name}
        >
          {obj.name ?? obj.type}
          {obj.groupId ? <span className="ml-1 text-[9px] text-slate-400">GRP</span> : null}
        </button>
      )}
      <button
        onClick={(e) => {
          e.stopPropagation();
          onEditStart();
        }}
        className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-slate-700"
        title="Rename"
      >
        <Pencil className="h-3 w-3" />
      </button>
      <button
        onClick={(e) => {
          e.stopPropagation();
          onToggleLock();
        }}
        className={cn("text-slate-400 hover:text-slate-700", obj.locked && "text-amber-600")}
        title={obj.locked ? "Unlock" : "Lock"}
      >
        {obj.locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
      </button>
      <button
        onClick={(e) => {
          e.stopPropagation();
          onToggleVisible();
        }}
        className={cn("text-slate-400 hover:text-slate-700", !obj.visible && "text-slate-300")}
        title={obj.visible ? "Hide" : "Show"}
      >
        {obj.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
      </button>
    </li>
  );
}
