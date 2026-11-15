import { describe, expect, it } from "vitest";
import { draftReducer, initialDraft } from "@/features/attendance/reducer";
import {
  localToday,
  observedArrival,
  totals,
  type Draft,
} from "@/features/attendance/model";
const draft: Draft = {
  session_id: "s",
  revision: 1,
  base_revision: 1,
  roster_revision: 1,
  roster: [
    { id: "a", name: "Cruz, Amihan" },
    { id: "b", name: "Cruz, Tomas" },
  ],
  marks: { a: "P", b: "P" },
  saved_at: "2026-11-05T01:00:00Z",
  retired_at: null,
};
describe("one attendance reducer", () => {
  it("keeps selection separate, targets stable eligible IDs, and undoes a batch in one step", () => {
    let state = initialDraft(draft);
    state = draftReducer(state, { type: "select", id: "b" });
    expect(state.marks).toEqual({ a: "P", b: "P" });
    state = draftReducer(state, {
      type: "mark",
      ids: [...state.selected, "not-eligible"],
      mark: "A",
    });
    expect(state.marks).toEqual({ a: "P", b: "A" });
    expect(totals(state.marks)).toEqual({ P: 1, A: 1, L: 0 });
    state = draftReducer(state, { type: "undo" });
    expect(state.marks).toEqual({ a: "P", b: "P" });
    expect(draftReducer(state, { type: "clear" }).selected).toEqual([]);
  });
  it("only marks the submitted edit confirmed and reopening restores the server copy", () => {
    let state = draftReducer(initialDraft(draft), {
      type: "mark",
      ids: ["a"],
      mark: "A",
    });
    const server = { ...draft, revision: 2, marks: { ...state.marks } };
    state = draftReducer(state, { type: "mark", ids: ["b"], mark: "L" });
    state = draftReducer(state, { type: "confirmed", draft: server, edit: 1 });
    expect(state.edit).toBe(2);
    expect(state.savedEdit).toBe(1);
    expect(state.marks.b).toBe("L");
    expect(
      draftReducer(state, { type: "restore", draft: server }).marks.b,
    ).toBe("P");
  });
  it("uses the inclusive 15-minute observation boundary and class-local date around UTC midnight", () => {
    expect(observedArrival(0)).toBe("P");
    expect(observedArrival(15)).toBe("P");
    expect(observedArrival(15.01)).toBe("L");
    expect(observedArrival(90)).toBe("L");
    for (const invalid of [-1, NaN, Infinity])
      expect(() => observedArrival(invalid)).toThrow();
    expect(localToday(new Date("2026-11-04T15:59:59Z"))).toBe("2026-11-04");
    expect(localToday(new Date("2026-11-04T16:00:00Z"))).toBe("2026-11-05");
  });
});
