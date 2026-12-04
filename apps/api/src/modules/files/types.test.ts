import { describe, it, expect } from "vitest";
import { fileTypeFor, isInline, safeFilename } from "./types";

describe("file types", () => {
  it("allows known types regardless of case, and refuses everything else", () => {
    expect(fileTypeFor("Notes.PDF")).toEqual({ ext: "pdf", mime: "application/pdf" });
    expect(fileTypeFor("lecture.mp4")?.mime).toBe("video/mp4");
    for (const bad of ["page.html", "logo.svg", "run.exe", "a.tar.gz", "noextension", "script.js", ".pdf.exe"]) {
      expect(fileTypeFor(bad)).toBeNull();
    }
  });
  it("cleans filenames", () => {
    expect(safeFilename("../../etc/passwd")).toBe("passwd");
    expect(safeFilename("C:\\Users\\a\\notes.pdf")).toBe("notes.pdf");
    expect(safeFilename("a\u0000b.pdf")).toBe("a_b.pdf");
    expect(safeFilename("")).toBe("file");
    const long = safeFilename("x".repeat(300) + ".pdf");
    expect(long).toHaveLength(120);
    expect(long.endsWith(".pdf")).toBe(true);
  });
  it("opens only safe media inline", () => {
    expect(isInline("video/mp4")).toBe(true);
    expect(isInline("application/pdf")).toBe(true);
    expect(isInline("text/plain")).toBe(false);
    expect(isInline("application/zip")).toBe(false);
  });
});
