// Eight-spoke wheel, ported from design/screens.jsx (primitives).
// The outline is the same shapes drawn `o` units wider beneath the gold layer.

const KNOBS: ReadonlyArray<readonly [number, number]> = [
  [50, 10], [78.28, 21.72], [90, 50], [78.28, 78.28],
  [50, 90], [21.72, 78.28], [10, 50], [21.72, 21.72],
];

const CUTS = {
  standard: { ring: 24, ringW: 5, spokeW: 3, knob: 6.5, hub: 6.5, o: 1.5, at: 40 },
  bold: { ring: 20, ringW: 9, spokeW: 6, knob: 8, hub: 6.5, o: 2, at: 39 },
} as const;

const VARIANTS = {
  color: { fill: "var(--color-gold-500)", outline: "var(--color-brown-800)" },
  "mono-dark": { fill: "var(--color-ink)", outline: "var(--color-ink)" },
  "on-dark": { fill: "var(--color-gold-500)", outline: "var(--color-cream)" },
} as const;

type WheelMarkProps = {
  size: number;
  /** Force the bold cut; by default it is used below 32px. */
  bold?: boolean;
  variant?: keyof typeof VARIANTS;
  className?: string;
  /** Accessible name; omit when decorative. */
  title?: string;
};

export function WheelMark({ size, bold, variant = "color", className, title }: WheelMarkProps) {
  const g = CUTS[(bold ?? size < 32) ? "bold" : "standard"];
  const knobs = KNOBS.map(([x, y]) => [50 + ((x - 50) * g.at) / 40, 50 + ((y - 50) * g.at) / 40] as const);
  const spokes = [0, 1, 2, 3].map((i) => `M${knobs[i][0]} ${knobs[i][1]}L${knobs[i + 4][0]} ${knobs[i + 4][1]}`).join("");
  const { fill, outline } = VARIANTS[variant];

  const layer = (color: string, extra: number) => (
    <>
      <circle cx="50" cy="50" r={g.ring} fill="none" stroke={color} strokeWidth={g.ringW + extra * 2} />
      <path d={spokes} stroke={color} strokeWidth={g.spokeW + extra * 2} />
      {knobs.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={g.knob + extra} fill={color} />
      ))}
      <circle cx="50" cy="50" r={g.hub + extra} fill={color} />
    </>
  );

  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      className={className}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
    >
      {title ? <title>{title}</title> : null}
      {layer(outline, g.o)}
      {layer(fill, 0)}
    </svg>
  );
}
