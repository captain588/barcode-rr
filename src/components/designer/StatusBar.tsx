type Props = {
  templateName: string;
  widthMm: number;
  heightMm: number;
  zoom: number;
  mouse: { x: number; y: number } | null;
  snap: boolean;
  grid: boolean;
};

export function StatusBar({
  templateName,
  widthMm,
  heightMm,
  zoom,
  mouse,
  snap,
  grid,
}: Props) {
  return (
    <div className="h-6 border-t border-slate-200 bg-slate-50 flex items-center gap-4 px-3 text-[11px] font-mono text-slate-600">
      <Item label="Template" value={templateName} />
      <Sep />
      <Item label="Size" value={`${widthMm} × ${heightMm} mm`} />
      <Sep />
      <Item label="Zoom" value={`${Math.round(zoom * 100)}%`} />
      <Sep />
      <Item
        label="X"
        value={mouse ? mouse.x.toFixed(1) : "—"}
        unit={mouse ? "mm" : ""}
      />
      <Item
        label="Y"
        value={mouse ? mouse.y.toFixed(1) : "—"}
        unit={mouse ? "mm" : ""}
      />
      <div className="ml-auto flex items-center gap-3">
        <Pill on={grid} label="Grid" />
        <Pill on={snap} label="Snap" />
      </div>
    </div>
  );
}

function Item({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="flex items-center gap-1">
      <span className="text-slate-400">{label}:</span>
      <span className="text-slate-800">
        {value}
        {unit ? ` ${unit}` : ""}
      </span>
    </div>
  );
}
function Sep() {
  return <span className="h-3 w-px bg-slate-300" />;
}
function Pill({ on, label }: { on: boolean; label: string }) {
  return (
    <span
      className={
        "px-1.5 py-0.5 rounded text-[10px] font-medium " +
        (on ? "bg-primary/10 text-primary" : "bg-slate-200 text-slate-500")
      }
    >
      {label} {on ? "ON" : "OFF"}
    </span>
  );
}
