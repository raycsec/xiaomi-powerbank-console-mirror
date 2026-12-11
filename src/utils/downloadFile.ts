export function downloadBlobFile(content: string, filename: string, mimeType: string): void {
  if (typeof document === "undefined" || typeof URL === "undefined") return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

export function downloadTextFile(content: string, filename: string): void {
  downloadBlobFile(content, filename, "text/plain;charset=utf-8");
}

export function downloadJsonFile(payload: unknown, filename: string): void {
  downloadBlobFile(JSON.stringify(payload, null, 2), filename, "application/json;charset=utf-8");
}
