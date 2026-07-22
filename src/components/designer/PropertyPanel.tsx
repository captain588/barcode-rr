import { MousePointer2, Lock, Unlock, Eye, EyeOff } from "lucide-react";
import { useDesigner } from "./store";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { BarcodeProps, DesignObject, DynamicProps, TextProps } from "./types";
import { LayersPanel } from "./LayersPanel";
import { DYNAMIC_FIELDS } from "./sampleData";
import { useProductBinding } from "./productBinding";


export function PropertyPanel() {
  const objects = useDesigner((s) => s.objects);
  const selectedIds = useDesigner((s) => s.selectedIds);
  const updateObject = useDesigner((s) => s.updateObject);
  const updateProps = useDesigner((s) => s.updateProps);
  const commit = useDesigner((s) => s.commit);
  const bringForward = useDesigner((s) => s.bringForward);
  const sendBackward = useDesigner((s) => s.sendBackward);
  const bringToFront = useDesigner((s) => s.bringToFront);
  const sendToBack = useDesigner((s) => s.sendToBack);

  const sel = objects.filter((o) => selectedIds.includes(o.id));
  const obj = sel.length === 1 ? sel[0] : null;

  return (
    <aside className="w-64 shrink-0 border-l border-slate-200 bg-white flex flex-col">
      <Tabs defaultValue="props" className="flex flex-col flex-1 min-h-0">
        <TabsList className="grid grid-cols-2 rounded-none border-b border-slate-200 bg-slate-50 h-9 shrink-0">
          <TabsTrigger value="props" className="text-xs data-[state=active]:bg-white">Properties</TabsTrigger>
          <TabsTrigger value="layers" className="text-xs data-[state=active]:bg-white">Layers</TabsTrigger>
        </TabsList>
        <TabsContent value="props" className="flex-1 min-h-0 overflow-hidden m-0">
          {!obj ? (
            <div className="p-6 flex flex-col items-center justify-center text-center">
              <div className="h-10 w-10 rounded-full bg-slate-100 flex items-center justify-center mb-2">
                <MousePointer2 className="h-5 w-5 text-slate-400" />
              </div>
              <div className="text-sm font-medium text-slate-700">
                {sel.length === 0 ? "No object selected" : `${sel.length} objects selected`}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                {sel.length === 0
                  ? "Click an object on the canvas to edit its properties."
                  : "Use the toolbar to align, distribute, group, or copy style."}
              </div>
            </div>
          ) : (
            <div className="h-full overflow-auto text-xs">
              <Section title={`${obj.type.toUpperCase()} · Common`}>
                <Row>
                  <NumField label="X" value={obj.x} onChange={(v) => { commit(); updateObject(obj.id, { x: v }); }} />
                  <NumField label="Y" value={obj.y} onChange={(v) => { commit(); updateObject(obj.id, { y: v }); }} />
                </Row>
                <Row>
                  <NumField label="W" value={obj.w} onChange={(v) => { commit(); updateObject(obj.id, { w: v }); }} />
                  <NumField label="H" value={obj.h} onChange={(v) => { commit(); updateObject(obj.id, { h: v }); }} />
                </Row>
                <Row>
                  <NumField label="Rotation" value={obj.rotation} onChange={(v) => { commit(); updateObject(obj.id, { rotation: v }); }} suffix="°" />
                  <NumField label="Opacity" value={obj.opacity} step={0.1} min={0} max={1} onChange={(v) => { commit(); updateObject(obj.id, { opacity: Math.max(0, Math.min(1, v)) }); }} />
                </Row>
                <div className="flex gap-1 mt-2">
                  {[0, 90, 180, 270].map((d) => (
                    <Button key={d} size="sm" variant="outline" className="h-7 px-2 text-[10px] flex-1"
                      onClick={() => { commit(); updateObject(obj.id, { rotation: d }); }}>
                      {d}°
                    </Button>
                  ))}
                </div>
                <div className="flex gap-2 mt-2">
                  <Button size="sm" variant="outline" className="h-7 flex-1" onClick={() => updateObject(obj.id, { locked: !obj.locked })}>
                    {obj.locked ? <Lock className="h-3 w-3 mr-1" /> : <Unlock className="h-3 w-3 mr-1" />}
                    {obj.locked ? "Locked" : "Unlocked"}
                  </Button>
                  <Button size="sm" variant="outline" className="h-7 flex-1" onClick={() => updateObject(obj.id, { visible: !obj.visible })}>
                    {obj.visible ? <Eye className="h-3 w-3 mr-1" /> : <EyeOff className="h-3 w-3 mr-1" />}
                    {obj.visible ? "Visible" : "Hidden"}
                  </Button>
                </div>
              </Section>

              <Section title="Layer">
                <div className="grid grid-cols-2 gap-1">
                  <Button size="sm" variant="outline" className="h-7 text-[10px]" onClick={bringForward}>Forward</Button>
                  <Button size="sm" variant="outline" className="h-7 text-[10px]" onClick={sendBackward}>Backward</Button>
                  <Button size="sm" variant="outline" className="h-7 text-[10px]" onClick={bringToFront}>To Front</Button>
                  <Button size="sm" variant="outline" className="h-7 text-[10px]" onClick={sendToBack}>To Back</Button>
                </div>
              </Section>

              {obj.type === "barcode" && <BarcodeSection obj={obj} onChange={(p) => { commit(); updateProps(obj.id, p); }} />}
              {obj.type === "qr" && <QrSection obj={obj} onChange={(p) => { commit(); updateProps(obj.id, p); }} />}
              {(obj.type === "text" || obj.type === "dynamic") && (
                <TextSection
                  obj={obj}
                  onChange={(p) => { commit(); updateProps(obj.id, p); }}
                  onSwitchToStatic={() => {
                    commit();
                    updateObject(obj.id, { type: "text" });
                    updateProps(obj.id, { text: "", field: undefined });
                  }}
                  onSwitchToField={(fieldKey) => {
                    const f = DYNAMIC_FIELDS.find((x) => x.key === fieldKey);
                    const token = f?.token ?? `#${fieldKey.toUpperCase()}#`;
                    commit();
                    updateObject(obj.id, { type: "dynamic" });
                    updateProps(obj.id, { text: token, field: fieldKey });
                  }}
                />
              )}
              {(obj.type === "rect" || obj.type === "circle" || obj.type === "line") && <ShapeSection obj={obj} onChange={(p) => { commit(); updateProps(obj.id, p); }} />}
              {(obj.type === "image" || obj.type === "logo") && <ImageSection obj={obj} onChange={(p) => { commit(); updateProps(obj.id, p); }} />}
            </div>
          )}
        </TabsContent>
        <TabsContent value="layers" className="flex-1 min-h-0 overflow-hidden m-0">
          <LayersPanel />
        </TabsContent>
      </Tabs>
    </aside>
  );
}


function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border-b border-slate-100">
      <div className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500 bg-slate-50">{title}</div>
      <div className="px-3 py-3 space-y-2">{children}</div>
    </div>
  );
}

function Row({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-2 gap-2">{children}</div>;
}

function NumField({
  label, value, onChange, step = 1, min, max, suffix,
}: {
  label: string; value: number; onChange: (n: number) => void;
  step?: number; min?: number; max?: number; suffix?: string;
}) {
  return (
    <div>
      <Label className="text-[10px] text-slate-500">{label}{suffix ? ` (${suffix})` : ""}</Label>
      <Input
        type="number"
        className="h-7 text-xs"
        value={Number.isFinite(value) ? Number(value.toFixed?.(2) ?? value) : 0}
        step={step}
        min={min}
        max={max}
        onChange={(e) => onChange(parseFloat(e.target.value) || 0)}
      />
    </div>
  );
}

function BarcodeSection({ obj, onChange }: { obj: DesignObject; onChange: (p: Partial<BarcodeProps>) => void }) {
  const p = obj.props as unknown as BarcodeProps;
  const orientation = (p.orientation ?? 0) as 0 | 90 | 180 | 270;
  const bound = !!p.boundToProduct;
  const product = useProductBinding((s) => s.product);
  const source: "manual" | "product" = bound ? "product" : "manual";
  return (
    <Section title="Barcode">
      <div>
        <Label className="text-[10px] text-slate-500">Barcode Source</Label>
        <Select
          value={source}
          onValueChange={(v) => onChange({ boundToProduct: v === "product" })}
        >
          <SelectTrigger className="h-7 text-xs"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="manual" className="text-xs">Manual</SelectItem>
            <SelectItem value="product" className="text-xs">Product Barcode</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {bound ? (
        <div>
          <Label className="text-[10px] text-slate-500">Product Barcode</Label>
          <Input
            className="h-7 text-xs font-mono"
            readOnly
            value={product?.barcode ?? "(no product selected)"}
          />
          <div className="text-[10px] text-slate-500 mt-1">
            Automatically uses the currently selected product's barcode.
          </div>
        </div>
      ) : (
        <div>
          <Label className="text-[10px] text-slate-500">Value</Label>
          <Input className="h-7 text-xs" value={p.value} onChange={(e) => onChange({ value: e.target.value })} />
        </div>
      )}
      <div>
        <Label className="text-[10px] text-slate-500">Symbology</Label>
        <Select value={p.symbology} onValueChange={(v) => onChange({ symbology: v })}>
          <SelectTrigger className="h-7 text-xs"><SelectValue /></SelectTrigger>
          <SelectContent>
            {["CODE128","CODE39","EAN13","EAN8","UPC","ITF","ITF14","MSI","pharmacode","codabar"].map((s) => (
              <SelectItem key={s} value={s} className="text-xs">{s}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div>
        <Label className="text-[10px] text-slate-500">Orientation</Label>
        <Select
          value={String(orientation)}
          onValueChange={(v) => onChange({ orientation: Number(v) as 0 | 90 | 180 | 270 })}
        >
          <SelectTrigger className="h-7 text-xs"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="0" className="text-xs">Horizontal (0°)</SelectItem>
            <SelectItem value="90" className="text-xs">Vertical (90°)</SelectItem>
            <SelectItem value="180" className="text-xs">180°</SelectItem>
            <SelectItem value="270" className="text-xs">270°</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="grid grid-cols-4 gap-1">
        {[0, 90, 180, 270].map((d) => (
          <Button
            key={d}
            size="sm"
            variant={orientation === d ? "default" : "outline"}
            className="h-7 px-1 text-[10px]"
            onClick={() => onChange({ orientation: d as 0 | 90 | 180 | 270 })}
          >
            {d}°
          </Button>
        ))}
      </div>
      <div className="flex items-center justify-between">
        <Label className="text-[11px]">Human Readable</Label>
        <Switch checked={p.humanReadable} onCheckedChange={(v) => onChange({ humanReadable: v })} />
      </div>
      <div>
        <Label className="text-[10px] text-slate-500">Text Position</Label>
        <Select value={p.textPosition} onValueChange={(v) => onChange({ textPosition: v as BarcodeProps["textPosition"] })}>
          <SelectTrigger className="h-7 text-xs"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="bottom" className="text-xs">Bottom</SelectItem>
            <SelectItem value="top" className="text-xs">Top</SelectItem>
            <SelectItem value="none" className="text-xs">None</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <Row>
        <NumField label="Bar Width" value={p.barWidth} step={1} min={1} max={6} onChange={(v) => onChange({ barWidth: v })} />
        <NumField label="Quiet Zone" value={p.quietZone} step={0.5} onChange={(v) => onChange({ quietZone: v })} suffix="mm" />
      </Row>
    </Section>
  );
}

function QrSection({ obj, onChange }: { obj: DesignObject; onChange: (p: Record<string, unknown>) => void }) {
  const p = obj.props as { value: string; ecc: "L"|"M"|"Q"|"H" };
  return (
    <Section title="QR Code">
      <div>
        <Label className="text-[10px] text-slate-500">Value</Label>
        <Input className="h-7 text-xs" value={p.value} onChange={(e) => onChange({ value: e.target.value })} />
      </div>
      <div>
        <Label className="text-[10px] text-slate-500">Error Correction</Label>
        <Select value={p.ecc} onValueChange={(v) => onChange({ ecc: v })}>
          <SelectTrigger className="h-7 text-xs"><SelectValue /></SelectTrigger>
          <SelectContent>
            {["L","M","Q","H"].map((v) => <SelectItem key={v} value={v} className="text-xs">{v}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
    </Section>
  );
}

function TextSection({
  obj,
  onChange,
  onSwitchToStatic,
  onSwitchToField,
}: {
  obj: DesignObject;
  onChange: (p: Partial<TextProps>) => void;
  onSwitchToStatic: () => void;
  onSwitchToField: (fieldKey: string) => void;
}) {
  const p = obj.props as unknown as TextProps & Partial<DynamicProps>;
  const isField = obj.type === "dynamic";
  const contentType: "static" | "field" = isField ? "field" : "static";
  const currentField = (p.field ?? "") as string;
  return (
    <Section title="Text">
      <div>
        <Label className="text-[10px] text-slate-500">Content Type</Label>
        <Select
          value={contentType}
          onValueChange={(v) => {
            if (v === "static") onSwitchToStatic();
            else onSwitchToField(currentField || "model_name");
          }}
        >
          <SelectTrigger className="h-7 text-xs"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="static" className="text-xs">Static Text</SelectItem>
            <SelectItem value="field" className="text-xs">Product Field</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {isField ? (
        <div>
          <Label className="text-[10px] text-slate-500">Product Field</Label>
          <Select
            value={currentField || undefined}
            onValueChange={(v) => onSwitchToField(v)}
          >
            <SelectTrigger className="h-7 text-xs"><SelectValue placeholder="Select field" /></SelectTrigger>
            <SelectContent className="max-h-72 overflow-auto">
              {DYNAMIC_FIELDS.map((f) => (
                <SelectItem key={f.key} value={f.key} className="text-xs">
                  {f.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="text-[10px] text-slate-500 mt-1 font-mono">{p.text}</div>
        </div>
      ) : (
        <div>
          <Label className="text-[10px] text-slate-500">Content</Label>
          <Input className="h-7 text-xs" value={p.text} onChange={(e) => onChange({ text: e.target.value })} />
        </div>
      )}
      <Row>
        <NumField label="Font Size" value={p.fontSize} step={1} min={4} onChange={(v) => onChange({ fontSize: v })} suffix="pt" />
        <div>
          <Label className="text-[10px] text-slate-500">Align</Label>
          <Select value={p.align} onValueChange={(v) => onChange({ align: v as TextProps["align"] })}>
            <SelectTrigger className="h-7 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              {["left","center","right"].map((v) => <SelectItem key={v} value={v} className="text-xs">{v}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </Row>
      <div className="grid grid-cols-3 gap-1">
        <Button size="sm" variant={p.bold ? "default" : "outline"} className="h-7 text-[10px]" onClick={() => onChange({ bold: !p.bold })}>B</Button>
        <Button size="sm" variant={p.italic ? "default" : "outline"} className="h-7 text-[10px] italic" onClick={() => onChange({ italic: !p.italic })}>I</Button>
        <Button size="sm" variant={p.underline ? "default" : "outline"} className="h-7 text-[10px] underline" onClick={() => onChange({ underline: !p.underline })}>U</Button>
      </div>
      <div>
        <Label className="text-[10px] text-slate-500">Color</Label>
        <Input type="color" className="h-7 p-1" value={p.color} onChange={(e) => onChange({ color: e.target.value })} />
      </div>
    </Section>
  );
}

function ShapeSection({ obj, onChange }: { obj: DesignObject; onChange: (p: Record<string, unknown>) => void }) {
  const p = obj.props as { strokeColor: string; strokeWidth: number; fillColor: string };
  return (
    <Section title="Appearance">
      <div>
        <Label className="text-[10px] text-slate-500">Stroke</Label>
        <Input type="color" className="h-7 p-1" value={p.strokeColor} onChange={(e) => onChange({ strokeColor: e.target.value })} />
      </div>
      <NumField label="Stroke Width" value={p.strokeWidth} step={0.1} min={0} onChange={(v) => onChange({ strokeWidth: v })} suffix="mm" />
      {obj.type !== "line" && (
        <div>
          <Label className="text-[10px] text-slate-500">Fill</Label>
          <div className="flex gap-1">
            <Input type="color" className="h-7 p-1 flex-1" value={p.fillColor === "transparent" ? "#ffffff" : p.fillColor}
              onChange={(e) => onChange({ fillColor: e.target.value })} />
            <Button size="sm" variant="outline" className="h-7 text-[10px]" onClick={() => onChange({ fillColor: "transparent" })}>None</Button>
          </div>
        </div>
      )}
    </Section>
  );
}

function ImageSection({ obj, onChange }: { obj: DesignObject; onChange: (p: Record<string, unknown>) => void }) {
  const p = obj.props as { src: string; fit: "contain"|"cover"|"stretch" };
  return (
    <Section title="Image">
      <div>
        <Label className="text-[10px] text-slate-500">Image URL / Data</Label>
        <Input className="h-7 text-xs" value={p.src} onChange={(e) => onChange({ src: e.target.value })} placeholder="https://..." />
      </div>
      <div>
        <Label className="text-[10px] text-slate-500">Upload</Label>
        <Input type="file" accept="image/*" className="h-7 text-xs"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            const r = new FileReader();
            r.onload = () => onChange({ src: String(r.result) });
            r.readAsDataURL(f);
          }} />
      </div>
      <div>
        <Label className="text-[10px] text-slate-500">Fit</Label>
        <Select value={p.fit} onValueChange={(v) => onChange({ fit: v })}>
          <SelectTrigger className="h-7 text-xs"><SelectValue /></SelectTrigger>
          <SelectContent>
            {["contain","cover","stretch"].map((v) => <SelectItem key={v} value={v} className="text-xs">{v}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
    </Section>
  );
}
