import {
  MousePointer2,
  Barcode,
  QrCode,
  Type,
  Braces,
  Image as ImageIcon,
  Sparkles,
  Square,
  Minus,
  Circle,
  type LucideIcon,
} from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export type ToolId =
  | "pointer"
  | "barcode"
  | "qr"
  | "text"
  | "dynamic"
  | "image"
  | "logo"
  | "rect"
  | "line"
  | "circle";

type Tool = { id: ToolId; label: string; icon: LucideIcon; disabled?: boolean };

const TOOLS: Tool[] = [
  { id: "pointer", label: "Pointer", icon: MousePointer2 },
  { id: "barcode", label: "Barcode", icon: Barcode, disabled: true },
  { id: "qr", label: "QR Code", icon: QrCode, disabled: true },
  { id: "text", label: "Text", icon: Type, disabled: true },
  { id: "dynamic", label: "Dynamic Text", icon: Braces, disabled: true },
  { id: "image", label: "Image", icon: ImageIcon, disabled: true },
  { id: "logo", label: "Logo", icon: Sparkles, disabled: true },
  { id: "rect", label: "Rectangle", icon: Square, disabled: true },
  { id: "line", label: "Line", icon: Minus, disabled: true },
  { id: "circle", label: "Circle", icon: Circle, disabled: true },
];

type Props = {
  active: ToolId;
  onSelect: (t: ToolId) => void;
};

export function Toolbox({ active, onSelect }: Props) {
  return (
    <TooltipProvider delayDuration={150}>
      <div className="w-12 shrink-0 bg-slate-50 border-r border-slate-200 flex flex-col items-center py-2 gap-1">
        {TOOLS.map((t) => {
          const Icon = t.icon;
          const isActive = active === t.id;
          return (
            <Tooltip key={t.id}>
              <TooltipTrigger asChild>
                <button
                  onClick={() => !t.disabled && onSelect(t.id)}
                  disabled={t.disabled}
                  className={cn(
                    "h-9 w-9 rounded-md flex items-center justify-center border transition-colors",
                    isActive
                      ? "bg-primary text-primary-foreground border-primary shadow-sm"
                      : "bg-white border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                    t.disabled && "opacity-40 cursor-not-allowed hover:bg-white",
                  )}
                >
                  <Icon className="h-4 w-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="right">
                {t.label}
                {t.disabled ? " (Build 04B)" : ""}
              </TooltipContent>
            </Tooltip>
          );
        })}
      </div>
    </TooltipProvider>
  );
}
