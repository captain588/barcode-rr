type Props = {
  orientation: "horizontal" | "vertical";
  /** length of the ruler in CSS px */
  length: number;
  /** pixels per millimeter (already zoom-adjusted) */
  pxPerMm: number;
  /** offset in CSS px where 0 mm sits along the ruler */
  originPx: number;
};

const THICKNESS = 20;

export function Ruler({ orientation, length, pxPerMm, originPx }: Props) {
  const isH = orientation === "horizontal";
  // Draw a tick every 1mm, longer every 5mm, labeled every 10mm.
  const totalMm = Math.ceil(length / pxPerMm) + 20;
  const startMm = -Math.ceil(originPx / pxPerMm) - 5;
  const ticks = [];
  for (let mm = startMm; mm <= startMm + totalMm; mm++) {
    const pos = originPx + mm * pxPerMm;
    if (pos < 0 || pos > length) continue;
    const major = mm % 10 === 0;
    const mid = mm % 5 === 0;
    const len = major ? 10 : mid ? 6 : 3;
    ticks.push(
      <g key={mm}>
        <line
          x1={isH ? pos : THICKNESS - len}
          y1={isH ? THICKNESS - len : pos}
          x2={isH ? pos : THICKNESS}
          y2={isH ? THICKNESS : pos}
          stroke="currentColor"
          strokeWidth={1}
        />
        {major && (
          <text
            x={isH ? pos + 2 : 2}
            y={isH ? 9 : pos + 9}
            fontSize={9}
            fill="currentColor"
            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          >
            {mm}
          </text>
        )}
      </g>,
    );
  }

  return (
    <svg
      width={isH ? length : THICKNESS}
      height={isH ? THICKNESS : length}
      className="text-slate-500 bg-slate-100 border-slate-200 shrink-0"
      style={{
        borderBottom: isH ? "1px solid rgb(226 232 240)" : undefined,
        borderRight: !isH ? "1px solid rgb(226 232 240)" : undefined,
      }}
    >
      {ticks}
    </svg>
  );
}

Ruler.THICKNESS = THICKNESS;
