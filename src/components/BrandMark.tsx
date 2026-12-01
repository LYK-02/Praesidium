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
