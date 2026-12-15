import { describe, expect, it } from "vitest";
import { fitNameCell } from "@/features/attendance/report-pdf";

describe("PDF roster name cells", () => {
  it("keeps short names on one normal-size line", () => {
    expect(fitNameCell("Cruz, Amihan", 28)).toEqual({ size: 8.5, lines: ["Cruz, Amihan"] });
  });

  it("keeps two names that share their first 28 characters distinguishable", () => {
    const a = fitNameCell("Dela Cruz-Villanueva, Maria Angelica", 28);
    const b = fitNameCell("Dela Cruz-Villanueva, Maria Antonette", 28);
    expect(a.lines.join(" ")).toBe("Dela Cruz-Villanueva, Maria Angelica");
    expect(b.lines.join(" ")).toBe("Dela Cruz-Villanueva, Maria Antonette");
    expect(a.lines).toHaveLength(2);
  });

  it("shows a full 120-character name in the single-meeting layout", () => {
    const name = `${"Santos ".repeat(17)}Laya`.slice(0, 120);
    expect(fitNameCell(name, 46).lines.join(" ")).toBe(name);
  });
});
