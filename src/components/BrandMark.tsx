import type { CSSProperties } from "react";

interface IconProps {
  size?: number;
  className?: string;
  style?: CSSProperties;
}

/** Irradiation-thinned Bastion P mark for dark surfaces (`assets/brand/symbol/praesidium-symbol-light.svg`). */
export function BastionMark({ size = 20, className, style }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 256 256"
      width={size}
      height={size}
      className={className}
      style={style}
      aria-hidden="true"
    >
      <path
        fill="currentColor"
        d="M41.5 21.5 H178 L214.5 58 V130 L178 166.5 H115.5 V123.5 H151 L171.5 103 V85 L151 64.5 H90.5 V214 L70 234.5 H41.5 Z"
      />
    </svg>
  );
}

/** Outlined geometric Bastion wordmark (`assets/brand/lockups/praesidium-wordmark-dark.svg`). */
export function BastionWordmark({ className, style }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 701 144"
      className={className}
      style={style}
      role="img"
      aria-label="Praesidium"
    >
      <g fill="currentColor">
        <path d="M24 24 H54 A28 28 0 0 1 54 80 H40 V120 H24 Z M40 38 V66 H54 A14 14 0 0 0 54 38 Z" />
        <path d="M96 24 H126 A27 27 0 0 1 130 77 L154.83 120 H137.25 L113 78 H112 V120 H96 Z M112 38 V64 H126 A13 13 0 0 0 126 38 Z" />
        <path d="M188.55 24 H204.55 L230.27 120 H213.27 L207.38 98 H185.72 L179.83 120 H162.83 Z M185.56 84 H207.54 L196.55 43 Z" />
        <path d="M245.27 24 H295.27 V38 H261.27 V65 H289.27 V79 H261.27 V106 H295.27 V120 H245.27 Z" />
        <path d="M362.27 44 C360.27 29 350.27 22 338.27 22 C323.27 22 313.27 33 313.27 47 C313.27 61 321.27 68 335.27 74 C346.27 79 350.27 83 350.27 93 C350.27 103 345.27 107 337.27 107 C329.27 107 325.27 102 324.27 95 H310.27 C311.27 112 321.27 122 337.27 122 C354.27 122 364.27 110 364.27 93 C364.27 78 355.27 70 342.27 64 C332.27 60 328.27 56 328.27 47 C328.27 39 332.27 35 338.27 35 C344.27 35 347.27 39 348.27 46 L362.27 44 Z" />
        <path d="M380.27 24 H396.27 V120 H380.27 Z" />
        <path d="M412.27 24 H428.27 A48 48 0 0 1 428.27 120 H412.27 Z M428.27 38 V106 H428.27 A34 34 0 0 0 428.27 38 Z" />
        <path d="M492.27 24 H508.27 V120 H492.27 Z" />
        <path d="M524.27 24 H540.27 V92 A14 14 0 0 0 568.27 92 V24 H584.27 V92 A30 30 0 0 1 524.27 92 Z" />
        <path d="M600.27 24 H618.27 L637.56 96 H638.98 L658.27 24 H676.27 V120 H661.27 V62 L645.73 120 H630.81 L615.27 62 V120 H600.27 Z" />
      </g>
    </svg>
  );
}

/** Architectural 16x16 UI control glyphs matching Praesidium's line weight (`strokeWidth: 1.5`). */
export function ChevronRightIcon({ size = 12, className, style }: IconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      width={size}
      height={size}
      className={className}
      style={style}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
    >
      <path d="M6 3.5 L10.5 8 L6 12.5" />
    </svg>
  );
}

export function PlusIcon({ size = 14, className, style }: IconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      width={size}
      height={size}
      className={className}
      style={style}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="square"
      aria-hidden="true"
    >
      <path d="M8 3 V13 M3 8 H13" />
    </svg>
  );
}

export function MinusIcon({ size = 14, className, style }: IconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      width={size}
      height={size}
      className={className}
      style={style}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="square"
      aria-hidden="true"
    >
      <path d="M3 8 H13" />
    </svg>
  );
}

export function ArrowDirectionIcon({
  direction,
  size = 12,
  className,
  style,
}: IconProps & { direction: "left" | "up" | "down" | "right" }) {
  const rotation =
    direction === "right"
      ? 0
      : direction === "down"
        ? 90
        : direction === "left"
          ? 180
          : -90;
  return (
    <svg
      viewBox="0 0 16 16"
      width={size}
      height={size}
      className={className}
      style={{ ...style, transform: `rotate(${rotation}deg)` }}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
    >
      <path d="M3 8 H12.5 M9 4.5 L12.5 8 L9 11.5" />
    </svg>
  );
}

/** Calm 96x96 architectural empty-workspace emblem (`assets/brand/elements/empty-workspace.svg`). */
export function EmptyWorkspaceEmblem({ size = 80 }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 96 96"
      width={size}
      height={size}
      aria-hidden="true"
    >
      <path
        fill="var(--border)"
        fillRule="evenodd"
        d="M12 12 H64 L84 32 V84 H12 Z M16 16 V80 H80 V33.6 L62.4 16 Z"
      />
      <path
        fill="var(--muted)"
        d="M47 34 H49 V49 H47 Z M33 61 L47 47 L49 49 L35 63 Z M63 61 L49 47 L47 49 L61 63 Z"
      />
      <circle cx="48" cy="34" r="6" fill="var(--accent)" />
      <circle cx="48" cy="48" r="5" fill="var(--grey)" />
      <circle cx="34" cy="62" r="4.5" fill="var(--muted)" />
      <circle cx="62" cy="62" r="4.5" fill="var(--muted)" />
    </svg>
  );
}

/** Companion Bastion-derived monochrome 24x24 glyphs (`assets/brand/elements/`). */
export function NodeRootIcon({ size = 16 }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M3 3 H16 L21 8 V21 H3 Z M6 6 V18 H18 V9.2 L14.8 6 Z"
      />
      <circle cx="12" cy="12" r="3" fill="currentColor" />
    </svg>
  );
}

export function NodeSemesterIcon({ size = 16 }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M3 4 H16.5 L21 8.5 V20 H3 Z M5.5 6.5 V17.5 H18.5 V9.5 L15.5 6.5 Z"
      />
      <rect x="7.5" y="10.5" width="9" height="2" fill="currentColor" />
      <rect x="7.5" y="14" width="6" height="2" fill="currentColor" />
    </svg>
  );
}

export function NodeSubjectIcon({ size = 16 }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M3 4 H17 L21 8 V20 H3 Z M5.5 6.5 V17.5 H18.5 V9 L16 6.5 Z"
      />
      <rect x="7" y="9" width="2" height="6" fill="currentColor" />
      <rect x="10" y="9" width="2" height="4.5" fill="currentColor" />
      <rect x="13" y="9" width="2" height="6" fill="currentColor" />
      <rect x="16" y="9" width="1.5" height="3.5" fill="currentColor" />
    </svg>
  );
}

export function NodeNoteIcon({ size = 16 }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M5 2 H14.5 L19 6.5 V22 H5 Z M7.5 4.5 V19.5 H16.5 V7.5 L13.5 4.5 Z"
      />
      <rect x="9.5" y="10" width="5" height="2" fill="currentColor" />
      <rect x="9.5" y="14" width="5" height="2" fill="currentColor" />
    </svg>
  );
}

export function WikilinkIcon({ size = 16 }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path
        fill="currentColor"
        d="M9 4 H5 L3 6 V18 L5 20 H9 V17.5 H5.8 L5.5 17.2 V6.8 L5.8 6.5 H9 Z"
      />
      <path
        fill="currentColor"
        d="M15 4 H19 L21 6 V18 L19 20 H15 V17.5 H18.2 L18.5 17.2 V6.8 L18.2 6.5 H15 Z"
      />
      <circle cx="9.5" cy="9.5" r="2" fill="currentColor" />
      <circle cx="14.5" cy="14.5" r="2" fill="currentColor" />
      <path
        fill="currentColor"
        d="M8.8 10.2 L10.2 8.8 L15.2 13.8 L13.8 15.2 Z"
      />
    </svg>
  );
}
