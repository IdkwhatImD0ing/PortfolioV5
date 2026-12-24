/** Just enough of a browser for the pointer modules' tests: an element that takes listeners, a window and a document. */
export class FakeElement extends EventTarget {
  style: Record<string, string> = {};
  clientHeight = 900;
  captured: number | null = null;
  getBoundingClientRect() {
    return { left: 0, top: 0, width: 1600, height: 900 };
  }
  setPointerCapture(id: number) {
    this.captured = id;
  }
  /** Sends an event with the given fields. */
  send(type: string, fields: object = {}) {
    const e = new Event(type, { cancelable: true });
    // timeStamp is a getter on the prototype: own properties win.
    for (const [k, v] of Object.entries(fields)) Object.defineProperty(e, k, { value: v });
    this.dispatchEvent(e);
    return e;
  }
}

export interface FakeBrowser {
  win: FakeElement;
  /** What document.querySelector finds (an open map, reader...). */
  open: { value: boolean };
  restore(): void;
}

export function fakeBrowser(): FakeBrowser {
  const g = globalThis as unknown as Record<string, unknown>;
  const before = { window: g.window, document: g.document };
  const win = new FakeElement();
  const open = { value: false };
  Object.assign(win, { getSelection: () => ({ removeAllRanges() {} }) });
  g.window = win;
  g.document = { body: { style: { userSelect: "auto" }, dataset: {} }, querySelector: () => (open.value ? {} : null) };
  return {
    win,
    open,
    restore() {
      g.window = before.window;
      g.document = before.document;
    },
  };
}
