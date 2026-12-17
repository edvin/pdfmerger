import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { inspectPdf } from "./inspect";

const fixture = (name: string) => new Uint8Array(readFileSync(new URL(`../../tests/fixtures/${name}`, import.meta.url)));
const kind = async (name: string) => {
  const r = await inspectPdf(fixture(name));
  return r.ok ? `ok:${r.pageCount}` : r.kind;
};

describe("inspectPdf", () => {
  it.each([
    ["valid.pdf", "ok:6"],
    ["garbled.pdf", "ok:6"], // damaged in the middle, but recoverable
    ["empty.pdf", "empty"],
    ["text.pdf", "notPdf"],
    ["random.pdf", "notPdf"],
    ["truncated.pdf", "damaged"],
    ["no-trailer.pdf", "damaged"],
    ["encrypted-user.pdf", "encrypted"],
    ["encrypted-owner.pdf", "encrypted"],
  ])("%s → %s", async (file, expected) => {
    expect(await kind(file)).toBe(expected);
  });
});
