import { MousePointer2 } from "lucide-react";

const SECTIONS = ["Position", "Size", "Rotation", "Text", "Barcode", "Appearance"];

export function PropertyPanel() {
  return (
    <aside className="w-64 shrink-0 border-l border-slate-200 bg-white flex flex-col">
      <div className="px-3 py-2 border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
        Properties
      </div>
      <div className="p-6 flex flex-col items-center justify-center text-center border-b border-slate-200">
        <div className="h-10 w-10 rounded-full bg-slate-100 flex items-center justify-center mb-2">
          <MousePointer2 className="h-5 w-5 text-slate-400" />
        </div>
        <div className="text-sm font-medium text-slate-700">No object selected</div>
        <div className="text-xs text-slate-500 mt-1">
          Select an object on the canvas to edit its properties.
        </div>
      </div>
      <div className="flex-1 overflow-auto">
        {SECTIONS.map((s) => (
          <div key={s} className="border-b border-slate-100">
            <div className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500 bg-slate-50">
              {s}
            </div>
            <div className="px-3 py-3 text-xs text-slate-400 italic">
              Available in Build 04B
            </div>
          </div>
        ))}
      </div>
    </aside>
  );
}
