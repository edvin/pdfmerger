import { describe, expect, it } from "vitest";
import { initialState, keptPages, reducer, type State } from "./model";

const ids = (s: State) => s.pages.map((p) => p.id);

describe("page list", () => {
  let s = reducer(initialState, { type: "add", doc: { id: "a", name: "a", path: "a", pageCount: 3, color: 0 } });
  s = reducer(s, { type: "add", doc: { id: "b", name: "b", path: "b", pageCount: 2, color: 1 } });

  it("appends pages in document order", () => expect(ids(s)).toEqual(["a:0", "a:1", "a:2", "b:0", "b:1"]));

  it("moves single pages", () => {
    expect(ids(reducer(s, { type: "movePage", from: 4, to: 0 }))).toEqual(["b:1", "a:0", "a:1", "a:2", "b:0"]);
  });

  it("regroups pages when a document moves, keeping their relative order", () => {
    const moved = reducer(reducer(s, { type: "movePage", from: 4, to: 0 }), { type: "moveDoc", from: 1, to: 0 });
    expect(ids(moved)).toEqual(["b:1", "b:0", "a:0", "a:1", "a:2"]);
  });

  it("soft-deletes and restores pages", () => {
    const removed = reducer(s, { type: "togglePage", id: "a:1" });
    expect(keptPages(removed).map((p) => p.id)).toEqual(["a:0", "a:2", "b:0", "b:1"]);
    expect(keptPages(reducer(removed, { type: "togglePage", id: "a:1" }))).toHaveLength(5);
  });

  it("rotates in 90° steps and wraps", () => {
    let r = s;
    for (let i = 0; i < 5; i++) r = reducer(r, { type: "rotatePage", id: "a:0" });
    expect(r.pages[0].rotation).toBe(90);
  });

  it("removes a document and its pages", () => {
    expect(ids(reducer(s, { type: "removeDoc", docId: "a" }))).toEqual(["b:0", "b:1"]);
  });
});
