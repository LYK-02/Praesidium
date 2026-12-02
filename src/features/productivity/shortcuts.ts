/**
 * Guard determining whether global workspace shortcuts (`Ctrl+K`, `Ctrl+N`)
 * should yield to text input inside CodeMirror or form fields (`UI_UX_SPECIFICATION.md`).
 */
export function isTextEditingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
    return true;
  }
  if (target.isContentEditable) {
    return true;
  }
  return Boolean(target.closest(".cm-editor"));
}

export function restoreElementFocus(element: HTMLElement | null): void {
  if (!element || !element.isConnected) {
    return;
  }
  window.requestAnimationFrame(() => {
    if (element.isConnected) {
      element.focus();
    }
  });
}
