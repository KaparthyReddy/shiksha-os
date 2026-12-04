const TYPES: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  txt: "text/plain",
  csv: "text/csv",
  md: "text/markdown",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  zip: "application/zip",
};

export const ALLOWED_EXTENSIONS = Object.keys(TYPES);

export function extensionOf(name: string): string {
  const m = /\.([A-Za-z0-9]{1,8})$/.exec(name.trim());
  return m ? m[1]!.toLowerCase() : "";
}

/** The stored type comes from the extension allowlist, never from what the browser says it is. */
export function fileTypeFor(name: string): { ext: string; mime: string } | null {
  const ext = extensionOf(name);
  const mime = TYPES[ext];
  return mime ? { ext, mime } : null;
}

/** A display-safe name: no path parts, no control or shell-ish characters, at most 120 chars (the end is kept). */
export function safeFilename(name: string): string {
  const base = name.replace(/\\/g, "/").split("/").pop() ?? "file";
  const cleaned = base.replace(/[\u0000-\u001f\u007f"<>:|?*]+/g, "_").trim();
  return (cleaned || "file").slice(-120);
}

/** Videos, images and PDFs open in the browser. Everything else downloads. */
export const isInline = (mime: string) => mime.startsWith("video/") || mime.startsWith("image/") || mime === "application/pdf";
