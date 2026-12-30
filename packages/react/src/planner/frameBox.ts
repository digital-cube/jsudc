// Where a scroll frame stands in what it shares with the parts drawn over it from beside it (the
// row heads' handle, their scrollbar), and how much of its height is drawn.
import { useLayoutEffect, useState } from "react";

export interface FrameBox {
  left: number;
  top: number;
  height: number;
}

export function useFrameBox(frame: HTMLElement): FrameBox | null {
  const [box, setBox] = useState<FrameBox | null>(null);
  useLayoutEffect(() => {
    const content = frame.querySelector<HTMLElement>("[data-scroll-frame-content]");
    const measure = () => {
      const next: FrameBox = {
        left: frame.offsetLeft + frame.clientLeft,
        top: frame.offsetTop + frame.clientTop,
        // The head and the panels; above the sideways scrollbar when they do not fit.
        height: Math.min(frame.clientHeight, content?.offsetHeight ?? frame.clientHeight),
      };
      setBox((b) =>
        b && b.left === next.left && b.top === next.top && b.height === next.height ? b : next,
      );
    };
    measure();
    if (typeof ResizeObserver !== "function") return;
    const watch = new ResizeObserver(measure);
    watch.observe(frame);
    if (content) watch.observe(content);
    return () => watch.disconnect();
  }, [frame]);
  return box;
}
