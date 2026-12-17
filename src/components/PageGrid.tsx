import { DndContext, DragEndEvent, DragOverlay, DragStartEvent, PointerSensor, closestCenter, useSensor, useSensors, KeyboardSensor } from "@dnd-kit/core";
import { SortableContext, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useState } from "react";
import type { Action, PageRef, SourceDoc } from "../lib/model";
import { Thumbnail } from "./Thumbnail";

interface Props {
  pages: PageRef[];
  sources: SourceDoc[];
  dispatch: (a: Action) => void;
  thumbWidth: number;
}

export function PageGrid({ pages, sources, dispatch, thumbWidth }: Props) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const [activeId, setActiveId] = useState<string | null>(null);
  const byId = new Map(sources.map((s) => [s.id, s]));
  // Output page numbers count only pages that will be exported.
  let n = 0;
  const outputNumber = new Map(pages.map((p) => [p.id, p.removed ? null : ++n]));
  const active = pages.find((p) => p.id === activeId);

  const onDragStart = (e: DragStartEvent) => setActiveId(String(e.active.id));
  const onDragEnd = (e: DragEndEvent) => {
    setActiveId(null);
    if (!e.over || e.active.id === e.over.id) return;
    const from = pages.findIndex((p) => p.id === e.active.id);
    const to = pages.findIndex((p) => p.id === e.over!.id);
    dispatch({ type: "movePage", from, to });
  };

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setActiveId(null)}>
      <SortableContext items={pages.map((p) => p.id)} strategy={rectSortingStrategy}>
        <div className="page-grid" style={{ ["--thumb-w" as string]: `${thumbWidth}px` }}>
          {pages.map((p) => (
            <SortablePage key={p.id} page={p} source={byId.get(p.docId)!} number={outputNumber.get(p.id) ?? null} dispatch={dispatch} width={thumbWidth} />
          ))}
        </div>
      </SortableContext>
      <DragOverlay>
        {active && (
          <div className="page-card dragging-overlay">
            <Thumbnail docId={active.docId} pageIndex={active.pageIndex} rotation={active.rotation} width={thumbWidth} />
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}

function SortablePage({ page, source, number, dispatch, width }: { page: PageRef; source: SourceDoc; number: number | null; dispatch: (a: Action) => void; width: number }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: page.id });
  return (
    <div
      ref={setNodeRef}
      className="page-card"
      data-removed={page.removed || undefined}
      data-dragging={isDragging || undefined}
      style={{ transform: CSS.Transform.toString(transform), transition, ["--src" as string]: `var(--src-${source.color % 6})` }}
      {...attributes}
      {...listeners}
    >
      <div className="page-frame">
        <Thumbnail docId={page.docId} pageIndex={page.pageIndex} rotation={page.rotation} width={width} />
        {page.removed ? (
          <span className="removed-pill">Removed</span>
        ) : (
          <div className="page-actions">
            <button title="Rotate" aria-label="Rotate page" onPointerDown={(e) => e.stopPropagation()} onClick={() => dispatch({ type: "rotatePage", id: page.id })}>
              <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden><path d="M13 8a5 5 0 1 1-1.6-3.7M13 2v3h-3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
            <button title="Remove page" aria-label="Remove page" onPointerDown={(e) => e.stopPropagation()} onClick={() => dispatch({ type: "togglePage", id: page.id })}>
              <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden><path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
            </button>
          </div>
        )}
      </div>
      {page.removed ? (
        <div className="page-meta">
          <span className="page-num struck">{page.pageIndex + 1}</span>
          <span>·</span>
          <button className="link" onPointerDown={(e) => e.stopPropagation()} onClick={() => dispatch({ type: "togglePage", id: page.id })}>
            Undo
          </button>
        </div>
      ) : (
        <div className="page-meta">
          <span className="page-num">{number}</span>
          <span className="src-dot" />
          <span className="page-src" title={`${source.name}, page ${page.pageIndex + 1}`}>
            {source.name} · p{page.pageIndex + 1}
          </span>
        </div>
      )}
    </div>
  );
}
