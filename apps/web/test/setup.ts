import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll } from 'vitest';

export const server = setupServer();

// jsdom lacks what ui-sdk popups and floating positioning use.
const emptyRectList = () =>
  Object.assign([] as DOMRect[], { item: () => null }) as unknown as DOMRectList;

if (typeof HTMLElement !== 'undefined') {
  HTMLElement.prototype.showPopover = function () {
    this.style.display = 'block';
  };
  HTMLElement.prototype.hidePopover = function () {
    this.style.display = '';
  };
}
if (typeof Element !== 'undefined') {
  Element.prototype.getAnimations = () => [];
  Element.prototype.scrollIntoView = function () {};
  Element.prototype.checkVisibility = () => true;
  Element.prototype.getClientRects = emptyRectList;
}
if (typeof Range !== 'undefined') {
  Range.prototype.getClientRects = emptyRectList;
  Range.prototype.getBoundingClientRect = () => new DOMRect(0, 0, 0, 0);
}
if (typeof document !== 'undefined') {
  document.elementFromPoint = () => null;
  document.elementsFromPoint = () => [];
}
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
  window.localStorage.clear();
});

afterAll(() => {
  server.close();
});
