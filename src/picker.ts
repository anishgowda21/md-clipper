const PICKER_HOST_ID = "md-clipper-picker-host";

function describeElement(el: Element): string {
  const tag = el.tagName.toLowerCase();
  const id = el.id ? `#${el.id}` : "";
  const classes = Array.from(el.classList)
    .slice(0, 2)
    .map((c) => `.${c}`)
    .join("");
  const rect = el.getBoundingClientRect();
  return `${tag}${id}${classes} · ${Math.round(rect.width)}×${Math.round(rect.height)}`;
}

export function startElementPicker(
  onPick: (element: Element) => void | Promise<void>,
  onCancel?: () => void,
): void {
  globalThis.__mdClipperPickerCleanup?.();
  globalThis.__mdClipperPickerCleanup = null;
  document.getElementById(PICKER_HOST_ID)?.remove();

  if (!document.documentElement) return;

  const host = document.createElement("div");
  host.id = PICKER_HOST_ID;
  host.style.cssText =
    "position:fixed;inset:0;z-index:2147483647;pointer-events:none;";

  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = `
    .highlight {
      position: fixed;
      border: 2px solid #2563eb;
      background: rgba(37, 99, 235, 0.14);
      border-radius: 4px;
      box-sizing: border-box;
      transition: all 40ms linear;
      display: none;
    }
    .hud {
      position: fixed;
      top: 12px;
      left: 50%;
      transform: translateX(-50%);
      font: 12px/1.35 system-ui, -apple-system, sans-serif;
      color: #fff;
      background: rgba(17, 24, 39, 0.92);
      border: 1px solid rgba(255, 255, 255, 0.16);
      padding: 6px 12px;
      border-radius: 999px;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.28);
      white-space: nowrap;
      max-width: 90vw;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .hud .sep {
      opacity: 0.5;
      margin: 0 6px;
    }
    .hud .hint {
      opacity: 0.85;
    }
  `;

  const highlight = document.createElement("div");
  highlight.className = "highlight";

  const hud = document.createElement("div");
  hud.className = "hud";
  const labelEl = document.createElement("span");
  labelEl.textContent = "Hover an element";
  const sepEl = document.createElement("span");
  sepEl.className = "sep";
  sepEl.textContent = "|";
  const hintEl = document.createElement("span");
  hintEl.className = "hint";
  hintEl.textContent = "Click clip · ↑/↓ parent/child · Esc cancel";
  hud.append(labelEl, sepEl, hintEl);

  shadow.append(style, highlight, hud);
  document.documentElement.append(host);

  let currentTarget: Element | null = null;
  let childStack: Element[] = [];
  const previousCursor = document.documentElement.style.cursor;
  document.documentElement.style.cursor = "crosshair";

  function updateHighlight(target: Element | null): void {
    currentTarget = target;
    if (!target) {
      highlight.style.display = "none";
      labelEl.textContent = "Hover an element";
      return;
    }
    const rect = target.getBoundingClientRect();
    highlight.style.display = "block";
    highlight.style.top = `${rect.top}px`;
    highlight.style.left = `${rect.left}px`;
    highlight.style.width = `${rect.width}px`;
    highlight.style.height = `${rect.height}px`;
    labelEl.textContent = describeElement(target);
  }

  function cleanup(): void {
    window.removeEventListener("mousemove", handleMouseMove, true);
    window.removeEventListener("click", handleClick, true);
    window.removeEventListener("mousedown", suppressEvent, true);
    window.removeEventListener("mouseup", suppressEvent, true);
    window.removeEventListener("pointerdown", suppressEvent, true);
    window.removeEventListener("pointerup", suppressEvent, true);
    window.removeEventListener("contextmenu", handleCancelEvent, true);
    window.removeEventListener("keydown", handleKeyDown, true);
    window.removeEventListener("scroll", handleReposition, true);
    window.removeEventListener("resize", handleReposition, true);
    document.documentElement.style.cursor = previousCursor;
    host.remove();
    if (globalThis.__mdClipperPickerCleanup === cleanup) {
      globalThis.__mdClipperPickerCleanup = null;
    }
  }

  function suppressEvent(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
  }

  function handleMouseMove(event: MouseEvent): void {
    const el = document.elementFromPoint(event.clientX, event.clientY);
    if (!el || el === host || host.contains(el)) return;
    if (el !== currentTarget) {
      childStack = [];
      updateHighlight(el);
    }
  }

  function handleReposition(): void {
    if (currentTarget) {
      updateHighlight(currentTarget);
    }
  }

  function handleClick(event: MouseEvent): void {
    suppressEvent(event);
    const picked =
      currentTarget ?? document.elementFromPoint(event.clientX, event.clientY);
    cleanup();
    if (picked && picked !== host && !host.contains(picked)) {
      void onPick(picked);
    }
  }

  function handleCancelEvent(event: Event): void {
    suppressEvent(event);
    cleanup();
    onCancel?.();
  }

  function handleKeyDown(event: KeyboardEvent): void {
    if (event.key === "Escape") {
      suppressEvent(event);
      cleanup();
      onCancel?.();
      return;
    }

    if (
      event.key === "ArrowUp" &&
      currentTarget?.parentElement &&
      currentTarget !== document.body
    ) {
      suppressEvent(event);
      childStack.push(currentTarget);
      updateHighlight(currentTarget.parentElement);
      return;
    }

    if (event.key === "ArrowDown" && childStack.length > 0) {
      suppressEvent(event);
      const next = childStack.pop() ?? null;
      if (next) updateHighlight(next);
      return;
    }

    if (event.key === "Enter" && currentTarget) {
      suppressEvent(event);
      const picked = currentTarget;
      cleanup();
      void onPick(picked);
    }
  }

  globalThis.__mdClipperPickerCleanup = cleanup;

  window.addEventListener("mousemove", handleMouseMove, true);
  window.addEventListener("click", handleClick, true);
  window.addEventListener("mousedown", suppressEvent, true);
  window.addEventListener("mouseup", suppressEvent, true);
  window.addEventListener("pointerdown", suppressEvent, true);
  window.addEventListener("pointerup", suppressEvent, true);
  window.addEventListener("contextmenu", handleCancelEvent, true);
  window.addEventListener("keydown", handleKeyDown, true);
  window.addEventListener("scroll", handleReposition, true);
  window.addEventListener("resize", handleReposition, true);
}
