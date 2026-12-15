type Listener = (event: MediaQueryListEvent) => void;

export function installMatchMedia(initialMatches: boolean) {
  const original = Object.getOwnPropertyDescriptor(window, "matchMedia");
  let matches = initialMatches;
  const listeners = new Set<Listener>();
  const mediaQueryList = {
    get matches() {
      return matches;
    },
    media: "(prefers-color-scheme: dark)",
    onchange: null,
    addEventListener: (_type: string, listener: Listener) => {
      listeners.add(listener);
    },
    removeEventListener: (_type: string, listener: Listener) => {
      listeners.delete(listener);
    },
    addListener: (listener: Listener) => {
      listeners.add(listener);
    },
    removeListener: (listener: Listener) => {
      listeners.delete(listener);
    },
    dispatchEvent: () => true,
  } as unknown as MediaQueryList;

  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: () => mediaQueryList,
  });

  return {
    setDark(next: boolean) {
      matches = next;
      for (const listener of [...listeners]) {
        listener({ matches, media: mediaQueryList.media } as MediaQueryListEvent);
      }
    },
    listenerCount: () => listeners.size,
    restore() {
      if (original === undefined) {
        delete (window as Partial<Window>).matchMedia;
      } else {
        Object.defineProperty(window, "matchMedia", original);
      }
    },
  };
}
