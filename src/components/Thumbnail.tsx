import { useEffect, useRef, useState } from "react";
import { renderThumbnail } from "../lib/pdf";

interface Props {
  docId: string;
  pageIndex: number;
  rotation: number;
  width: number;
}

/** Lazily renders a page once it scrolls into view. */
/** Render at a couple of fixed sizes so the zoom slider just scales cached images. */
const renderWidth = (w: number) => (w <= 60 ? 60 : w <= 140 ? 140 : 240);

export function Thumbnail({ docId, pageIndex, rotation, width }: Props) {
  const rw = renderWidth(width);
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setVisible(true), { rootMargin: "400px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    renderThumbnail(docId, pageIndex, rotation, rw)
      .then((url) => !cancelled && setSrc(url))
      .catch((e) => {
        console.error(`Thumbnail ${docId}:${pageIndex} failed`, e);
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [visible, docId, pageIndex, rotation, rw]);

  return (
    <div ref={ref} className="thumb" data-state={src ? "ready" : failed ? "failed" : "loading"}>
      {src && <img src={src} alt={`Page ${pageIndex + 1}`} draggable={false} />}
      {failed && (
        <span className="thumb-error" title="This page is damaged and can't be previewed. It may not appear correctly in the merged PDF.">
          No preview
        </span>
      )}
    </div>
  );
}
