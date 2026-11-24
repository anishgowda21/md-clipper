const TOAST_HOST_ID = "md-clipper-toast-host";
let dismissTimer: ReturnType<typeof setTimeout> | undefined;

export function showPageToast(message: string, isError = false): void {
  if (!document.documentElement) return;

  if (dismissTimer !== undefined) {
    clearTimeout(dismissTimer);
    dismissTimer = undefined;
  }

  document.getElementById(TOAST_HOST_ID)?.remove();

  const host = document.createElement("div");
  host.id = TOAST_HOST_ID;
  host.style.cssText =
    "position:fixed;bottom:16px;right:16px;z-index:2147483647;pointer-events:none;";

  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = `
    .toast {
      font: 13px/1.35 system-ui, -apple-system, sans-serif;
      color: #fff;
      background: ${isError ? "rgba(185, 28, 28, 0.94)" : "rgba(17, 24, 39, 0.92)"};
      border: 1px solid rgba(255, 255, 255, 0.14);
      padding: 8px 12px;
      border-radius: 8px;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.28);
      max-width: 360px;
      word-break: break-word;
      opacity: 1;
      transition: opacity 200ms ease;
    }
    .toast.fade {
      opacity: 0;
    }
  `;

  const box = document.createElement("div");
  box.className = "toast";
  box.textContent = message;

  shadow.append(style, box);
  document.documentElement.append(host);

  dismissTimer = setTimeout(() => {
    box.classList.add("fade");
    dismissTimer = setTimeout(() => {
      host.remove();
      dismissTimer = undefined;
    }, 220);
  }, 2400);
}
