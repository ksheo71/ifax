import "@testing-library/jest-dom/vitest";

// jsdom's Blob/File implementation does not implement arrayBuffer()/text(),
// since jsdom does not perform real I/O. Route handlers (and the Fetch API
// spec) rely on File#arrayBuffer(), so polyfill it here for tests that
// construct File/Blob instances via the jsdom-provided globals.
if (typeof Blob !== "undefined" && !Blob.prototype.arrayBuffer) {
  Blob.prototype.arrayBuffer = function (this: Blob): Promise<ArrayBuffer> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(this);
    });
  };
}
