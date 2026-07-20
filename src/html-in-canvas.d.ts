// Type declarations for the experimental HTML-in-Canvas proposal.
// https://github.com/WICG/html-in-canvas
//
// These APIs ship behind a flag in Chromium (chrome://flags/#canvas-draw-element)
// and are not yet part of the standard DOM typings, so we augment them here.

/** A transferable snapshot of an element's rendering. */
interface ElementImage {
  readonly width: number;
  readonly height: number;
  close(): void;
}

interface CanvasDrawElementImage {
  /** Draw a canvas child (or ElementImage snapshot) and return the CSS
   *  transform to keep the source element's DOM location in sync. */
  drawElementImage(element: Element | ElementImage, dx: number, dy: number): DOMMatrix;
  drawElementImage(
    element: Element | ElementImage,
    dx: number,
    dy: number,
    dwidth: number,
    dheight: number,
  ): DOMMatrix;
  drawElementImage(
    element: Element | ElementImage,
    sx: number,
    sy: number,
    swidth: number,
    sheight: number,
    dx: number,
    dy: number,
    dwidth?: number,
    dheight?: number,
  ): DOMMatrix;
}

interface CanvasRenderingContext2D extends CanvasDrawElementImage {}
interface OffscreenCanvasRenderingContext2D extends CanvasDrawElementImage {}

interface PaintEvent extends Event {
  readonly changedElements: ReadonlyArray<Element>;
}

interface HTMLCanvasElement {
  /** Opts canvas children into layout + hit testing (set via `layoutsubtree` attr). */
  layoutSubtree: boolean;
  onpaint: ((this: HTMLCanvasElement, ev: PaintEvent) => unknown) | null;
  /** Request a one-off paint event even if nothing changed (like rAF). */
  requestPaint(): void;
  captureElementImage(element: Element): ElementImage;
  getElementTransform(element: Element | ElementImage, drawTransform: DOMMatrix): DOMMatrix;
}
