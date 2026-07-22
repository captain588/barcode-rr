type Props = {
  widthPx: number;
  heightPx: number;
  pxPerMm: number;
};

export function GridOverlay({ widthPx, heightPx, pxPerMm }: Props) {
  const step = pxPerMm; // 1mm
  const majorStep = pxPerMm * 5;
  return (
    <svg
      width={widthPx}
      height={heightPx}
      className="absolute inset-0 pointer-events-none"
    >
      <defs>
        <pattern id="grid-minor" width={step} height={step} patternUnits="userSpaceOnUse">
          <path
            d={`M ${step} 0 L 0 0 0 ${step}`}
            fill="none"
            stroke="rgb(226 232 240)"
            strokeWidth={0.5}
          />
        </pattern>
        <pattern
          id="grid-major"
          width={majorStep}
          height={majorStep}
          patternUnits="userSpaceOnUse"
        >
          <rect width={majorStep} height={majorStep} fill="url(#grid-minor)" />
          <path
            d={`M ${majorStep} 0 L 0 0 0 ${majorStep}`}
            fill="none"
            stroke="rgb(203 213 225)"
            strokeWidth={0.75}
          />
        </pattern>
      </defs>
      <rect width={widthPx} height={heightPx} fill="url(#grid-major)" />
    </svg>
  );
}
