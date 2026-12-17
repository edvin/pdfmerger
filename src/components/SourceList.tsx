import { DndContext, DragEndEvent, PointerSensor, closestCenter, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import { CSS } from "@dnd-kit/utilities";
import type { Action, SourceDoc } from "../lib/model";
import { Thumbnail } from "./Thumbnail";

export function SourceList({ sources, dispatch, onRemove }: { sources: SourceDoc[]; dispatch: (a: Action) => void; onRemove: (id: string) => void }) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));
  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    dispatch({ type: "moveDoc", from: sources.findIndex((s) => s.id === e.active.id), to: sources.findIndex((s) => s.id === e.over!.id) });
  };
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[restrictToVerticalAxis]} onDragEnd={onDragEnd}>
      <SortableContext items={sources.map((s) => s.id)} strategy={verticalListSortingStrategy}>
        <ul className="source-list">
          {sources.map((s) => (
            <SourceItem key={s.id} source={s} onRemove={onRemove} />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}

function SourceItem({ source, onRemove }: { source: SourceDoc; onRemove: (id: string) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: source.id });
  return (
    <li
      ref={setNodeRef}
      className="source-item"
      data-dragging={isDragging || undefined}
      style={{ transform: CSS.Transform.toString(transform), transition, ["--src" as string]: `var(--src-${source.color % 6})` }}
      {...attributes}
      {...listeners}
    >
      <svg className="grip" width="8" height="14" viewBox="0 0 8 14" aria-hidden>
        {[0, 5, 10].flatMap((y) => [0, 5].map((x) => <circle key={`${x}${y}`} cx={x + 1.5} cy={y + 2} r="1.2" />))}
      </svg>
      <Thumbnail docId={source.id} pageIndex={0} rotation={0} width={34} />
      <div className="source-text">
        <span className="source-name" title={source.path}>
          {source.name}
        </span>
        <span className="source-pages">
          {source.pageCount} {source.pageCount === 1 ? "page" : "pages"}
        </span>
      </div>
      <span className="src-dot" />
      <button className="icon-btn" title="Remove file" onPointerDown={(e) => e.stopPropagation()} onClick={() => onRemove(source.id)}>
        ×
      </button>
    </li>
  );
}
