import { describe, expect, it } from "vitest";
import { createZip, crc32 } from "./zip";

/** A small reader for the files this writer makes, so the tests can look inside. */
function readZip(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder();
  const end = bytes.length - 22;
  expect(view.getUint32(end, true)).toBe(0x06054b50);
  const count = view.getUint16(end + 10, true);
  expect(view.getUint16(end + 8, true)).toBe(count);
  const directorySize = view.getUint32(end + 12, true);
  const directoryStart = view.getUint32(end + 16, true);
  expect(directoryStart + directorySize).toBe(end);

  const entries: {
    name: string;
    text: string;
    crc: number;
    time: number;
    date: number;
    flags: number;
  }[] = [];
  let at = directoryStart;
  for (let i = 0; i < count; i++) {
    expect(view.getUint32(at, true)).toBe(0x02014b50);
    const flags = view.getUint16(at + 8, true);
    const method = view.getUint16(at + 10, true);
    const time = view.getUint16(at + 12, true);
    const date = view.getUint16(at + 14, true);
    const crc = view.getUint32(at + 16, true);
    const size = view.getUint32(at + 20, true);
    expect(view.getUint32(at + 24, true)).toBe(size); // nothing is squeezed
    expect(method).toBe(0);
    const nameLength = view.getUint16(at + 28, true);
    const local = view.getUint32(at + 42, true);
    const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));

    // the same facts are written again in front of the data
    expect(view.getUint32(local, true)).toBe(0x04034b50);
    expect(view.getUint32(local + 14, true)).toBe(crc);
    expect(view.getUint32(local + 18, true)).toBe(size);
    expect(
      decoder.decode(bytes.subarray(local + 30, local + 30 + view.getUint16(local + 26, true))),
    ).toBe(name);
    const dataStart =
      local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const data = bytes.subarray(dataStart, dataStart + size);
    expect(crc32(data)).toBe(crc);
    entries.push({ name, text: decoder.decode(data), crc, time, date, flags });
    at += 46 + nameLength;
  }
  expect(at).toBe(end);
  return entries;
}

describe("crc32", () => {
  it("matches the known check values", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array(0))).toBe(0);
    expect(crc32(new TextEncoder().encode("a"))).toBe(0xe8b7be43);
    expect(crc32(new TextEncoder().encode("The quick brown fox jumps over the lazy dog"))).toBe(
      0x414fa339,
    );
  });
});

describe("createZip", () => {
  it("makes a zip with just the end marker when there are no files", () => {
    const zip = createZip([]);
    expect(zip).toHaveLength(22);
    expect(readZip(zip)).toEqual([]);
  });

  it("stores each file under its path with its text", () => {
    const zip = createZip([
      { path: "components/App/App.tsx", content: "export function App() {}\n" },
      { path: "components/App/Header/Header.tsx", content: "export function Header() {}\n" },
    ]);
    expect(readZip(zip).map((e) => [e.name, e.text])).toEqual([
      ["components/App/App.tsx", "export function App() {}\n"],
      ["components/App/Header/Header.tsx", "export function Header() {}\n"],
    ]);
  });

  it("keeps letters outside plain English, in names and in text", () => {
    const zip = createZip([{ path: "café/ünï.txt", content: "naïve – 日本語 🙂" }]);
    const [entry] = readZip(zip);
    expect(entry.name).toBe("café/ünï.txt");
    expect(entry.text).toBe("naïve – 日本語 🙂");
    expect(entry.flags & 0x0800).toBe(0x0800); // says the names are UTF-8
  });

  it("stores an empty file", () => {
    const [entry] = readZip(createZip([{ path: "empty.txt", content: "" }]));
    expect(entry.text).toBe("");
    expect(entry.crc).toBe(0);
  });

  it("writes the time of the file the way zip programs read it", () => {
    const [entry] = readZip(
      createZip([{ path: "a.txt", content: "a" }], new Date(2026, 10, 28, 13, 45, 30)),
    );
    expect(entry.date).toBe(((2026 - 1980) << 9) | (11 << 5) | 28);
    expect(entry.time).toBe((13 << 11) | (45 << 5) | 15); // seconds are kept in twos
  });

  it("does not go back before 1980, the first year a zip can say", () => {
    const [entry] = readZip(createZip([{ path: "a.txt", content: "a" }], new Date(1970, 0, 1)));
    expect(entry.date >> 9).toBe(0);
  });

  it("refuses paths that would land outside the folder it is unzipped into", () => {
    expect(() => createZip([{ path: "/etc/passwd", content: "" }])).toThrow(/path/i);
    expect(() => createZip([{ path: "../up.txt", content: "" }])).toThrow(/path/i);
    expect(() => createZip([{ path: "a/../../b.txt", content: "" }])).toThrow(/path/i);
    expect(() => createZip([{ path: "", content: "" }])).toThrow(/path/i);
    expect(() => createZip([{ path: "a\\b.txt", content: "" }])).toThrow(/path/i);
  });

  it("handles many files and a large one", () => {
    const files = Array.from({ length: 300 }, (_, i) => ({
      path: `f/${i}.txt`,
      content: `file ${i}`,
    }));
    files.push({ path: "big.txt", content: "x".repeat(300_000) });
    const entries = readZip(createZip(files));
    expect(entries).toHaveLength(301);
    expect(entries[299].text).toBe("file 299");
    expect(entries[300].text).toHaveLength(300_000);
  });
});
