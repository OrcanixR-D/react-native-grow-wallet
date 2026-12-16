import React from "react";
import Svg, { Circle, Path, Rect } from "react-native-svg";

// The sheet's own icon set: outline glyphs on a 24x24 grid, drawn with
// react-native-svg so the sheet needs no icon font (works in plain React
// Native and in Expo alike).

type Glyph = (color: string) => React.ReactNode;

const stroke = (color: string) => ({
  stroke: color,
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  fill: "none",
});

const ICONS = {
  // payment methods
  card: (c) => (
    <>
      <Rect x={3} y={5} width={18} height={14} rx={2.5} {...stroke(c)} />
      <Path d="M3 10h18M7 15h4" {...stroke(c)} />
    </>
  ),
  "phone-check": (c) => (
    <>
      <Rect x={6.5} y={2.5} width={11} height={19} rx={2.5} {...stroke(c)} />
      <Path d="M9.5 12l2 2 3.5-4M11 18.5h2" {...stroke(c)} />
    </>
  ),
  bank: (c) => (
    <Path
      d="M3 9.5L12 4l9 5.5H3zM5.5 12v5M10 12v5M14 12v5M18.5 12v5M3 20h18"
      {...stroke(c)}
    />
  ),
  wallet: (c) => (
    <>
      <Path
        d="M19 7V6a2 2 0 0 0-2-2H5.5A2.5 2.5 0 0 0 3 6.5V18a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2H5"
        {...stroke(c)}
      />
      <Path d="M16.5 13.5h.01" {...stroke(c)} strokeWidth={2.6} />
    </>
  ),
  contactless: (c) => (
    <Path
      d="M7.5 8.5a5 5 0 0 1 0 7M11 6.5a8 8 0 0 1 0 11M14.5 4.5a11 11 0 0 1 0 15"
      {...stroke(c)}
    />
  ),
  transfer: (c) => (
    <Path
      d="M4 8.5h14M14 4.5l4 4-4 4M20 15.5H6M10 11.5l-4 4 4 4"
      {...stroke(c)}
    />
  ),

  // customer fields
  user: (c) => (
    <>
      <Circle cx={12} cy={8} r={4} {...stroke(c)} />
      <Path d="M4.5 20a7.5 6 0 0 1 15 0" {...stroke(c)} />
    </>
  ),
  phone: (c) => (
    <Path
      d="M6.5 3.5h2.8l1.7 4.3-2.3 1.4a10.5 10.5 0 0 0 6.1 6.1l1.4-2.3 4.3 1.7v2.8a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.5 5.7a2 2 0 0 1 2-2.2z"
      {...stroke(c)}
    />
  ),
  mail: (c) => (
    <>
      <Rect x={3} y={5} width={18} height={14} rx={2.5} {...stroke(c)} />
      <Path d="M3.5 7l8.5 6 8.5-6" {...stroke(c)} />
    </>
  ),
  document: (c) => (
    <Path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6" {...stroke(c)} />
  ),
  "id-card": (c) => (
    <>
      <Rect x={3} y={5} width={18} height={14} rx={2.5} {...stroke(c)} />
      <Circle cx={9} cy={10.5} r={2} {...stroke(c)} />
      <Path d="M6 16a3 2.5 0 0 1 6 0M14.5 10h3.5M14.5 14h3.5" {...stroke(c)} />
    </>
  ),
  pin: (c) => (
    <>
      <Path
        d="M12 21s-7-6-7-11.5a7 7 0 0 1 14 0C19 15 12 21 12 21z"
        {...stroke(c)}
      />
      <Circle cx={12} cy={9.5} r={2.5} {...stroke(c)} />
    </>
  ),

  // status and actions
  info: (c) => (
    <>
      <Circle cx={12} cy={12} r={9} {...stroke(c)} />
      <Path d="M12 11v5.5M12 7.5h.01" {...stroke(c)} />
    </>
  ),
  alert: (c) => (
    <>
      <Circle cx={12} cy={12} r={9} {...stroke(c)} />
      <Path d="M12 7.5V13M12 16.5h.01" {...stroke(c)} />
    </>
  ),
  "check-circle": (c) => (
    <>
      <Circle cx={12} cy={12} r={10} fill={c} />
      <Path d="M7.5 12.5l3 3 6-6.5" {...stroke("#fff")} strokeWidth={2.2} />
    </>
  ),
  "close-circle": (c) => (
    <>
      <Circle cx={12} cy={12} r={10} fill={c} />
      <Path d="M9 9l6 6M15 9l-6 6" {...stroke("#fff")} strokeWidth={2.2} />
    </>
  ),
  "close-circle-outline": (c) => (
    <>
      <Circle cx={12} cy={12} r={9} {...stroke(c)} />
      <Path d="M9.5 9.5l5 5M14.5 9.5l-5 5" {...stroke(c)} />
    </>
  ),
  check: (c) => <Path d="M5 12.5l4.5 4.5L19 7.5" {...stroke(c)} />,
  close: (c) => <Path d="M6 6l12 12M18 6L6 18" {...stroke(c)} />,
  "chevron-down": (c) => <Path d="M6 9l6 6 6-6" {...stroke(c)} />,
  "arrow-right": (c) => <Path d="M5 12h14M13 6l6 6-6 6" {...stroke(c)} />,
  external: (c) => (
    <Path
      d="M14 4h6v6M20 4l-8.5 8.5M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"
      {...stroke(c)}
    />
  ),
  "shield-lock": (c) => (
    <>
      <Path
        d="M12 3l7 3v5c0 4.5-3 8.4-7 10-4-1.6-7-5.5-7-10V6z"
        {...stroke(c)}
      />
      <Rect x={9.5} y={11} width={5} height={4} rx={1} {...stroke(c)} />
      <Path d="M10.5 11V9.5a1.5 1.5 0 0 1 3 0V11" {...stroke(c)} />
    </>
  ),
  search: (c) => (
    <>
      <Circle cx={10.5} cy={10.5} r={6.5} {...stroke(c)} />
      <Path d="M15.5 15.5L20 20" {...stroke(c)} />
    </>
  ),
  hash: (c) => (
    <Path d="M9.5 4L8 20M16 4l-1.5 16M4.5 9h15M4 15h15" {...stroke(c)} />
  ),
  timer: (c) => (
    <>
      <Circle cx={12} cy={13} r={8} {...stroke(c)} />
      <Path d="M12 9v4l2.5 2M10 2.5h4" {...stroke(c)} />
    </>
  ),
} satisfies Record<string, Glyph>;

export type IconName = keyof typeof ICONS;

export function Icon({
  name,
  size = 24,
  color = "#000",
}: {
  name: IconName;
  size?: number;
  color?: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {ICONS[name](color)}
    </Svg>
  );
}
