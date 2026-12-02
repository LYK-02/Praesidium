import "@testing-library/jest-dom/vitest";

// Provide minimal DOM Range rect geometry missing in jsdom for CodeMirror 6 measurements.
if (
  typeof Range !== "undefined" &&
  typeof Range.prototype.getClientRects !== "function"
) {
  Range.prototype.getClientRects = function getClientRects() {
    const empty = {
      length: 0,
      item: () => null,
      [Symbol.iterator]: function* emptyIterator() {},
    };
    return empty as unknown as DOMRectList;
  };
}

if (
  typeof Range !== "undefined" &&
  typeof Range.prototype.getBoundingClientRect !== "function"
) {
  Range.prototype.getBoundingClientRect = function getBoundingClientRect() {
    return {
      x: 0,
      y: 0,
      width: 0,
      height: 0,
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      toJSON: () => ({}),
    } as DOMRect;
  };
}
