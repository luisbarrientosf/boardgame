import { Html as DreiHtml } from '@react-three/drei';
import type { ComponentProps } from 'react';

/**
 * Stable DOM layer for drei <Html> labels. Without an explicit portal drei appends labels to the canvas parent
 * it reads from the event system, which changes once after mount and drops labels created in the first frame.
 */
const htmlLayer: { current: HTMLDivElement | null } = { current: null };
// Stable ref callback that never clears the layer: an inline callback is re-run (null, then the element) on every
// render, and a label rendered in between would attach somewhere else and later fail to detach.
export const setHtmlLayer = (el: HTMLDivElement | null) => {
  if (el) htmlLayer.current = el;
};
export function Html(props: ComponentProps<typeof DreiHtml>) {
  return <DreiHtml portal={htmlLayer as React.RefObject<HTMLElement>} {...props} />;
}
