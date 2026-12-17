export type Rotation = 0 | 90 | 180 | 270;

export interface SourceDoc {
  id: string;
  name: string;
  path: string;
  pageCount: number;
  /** Index into the source palette, used to tag pages with their origin. */
  color: number;
}

export interface PageRef {
  /** Stable id for drag-and-drop. */
  id: string;
  docId: string;
  pageIndex: number;
  rotation: Rotation;
  /** Soft-deleted: shown dimmed, skipped on export, can be restored. */
  removed: boolean;
}

export interface State {
  sources: SourceDoc[];
  pages: PageRef[];
}

export type Action =
  | { type: "add"; doc: SourceDoc }
  | { type: "removeDoc"; docId: string }
  | { type: "moveDoc"; from: number; to: number }
  | { type: "movePage"; from: number; to: number }
  | { type: "togglePage"; id: string }
  | { type: "rotatePage"; id: string }
  | { type: "clear" };

export const initialState: State = { sources: [], pages: [] };

export function arrayMove<T>(arr: T[], from: number, to: number): T[] {
  const next = arr.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "add": {
      const newPages: PageRef[] = Array.from({ length: action.doc.pageCount }, (_, i) => ({
        id: `${action.doc.id}:${i}`,
        docId: action.doc.id,
        pageIndex: i,
        rotation: 0,
        removed: false,
      }));
      return { sources: [...state.sources, action.doc], pages: [...state.pages, ...newPages] };
    }
    case "removeDoc":
      return {
        sources: state.sources.filter((d) => d.id !== action.docId),
        pages: state.pages.filter((p) => p.docId !== action.docId),
      };
    case "moveDoc": {
      // Regroup pages by the new document order, keeping each document's pages in their current relative order.
      const sources = arrayMove(state.sources, action.from, action.to);
      const pages = sources.flatMap((d) => state.pages.filter((p) => p.docId === d.id));
      return { sources, pages };
    }
    case "movePage":
      return { ...state, pages: arrayMove(state.pages, action.from, action.to) };
    case "togglePage":
      return {
        ...state,
        pages: state.pages.map((p) => (p.id === action.id ? { ...p, removed: !p.removed } : p)),
      };
    case "rotatePage":
      return {
        ...state,
        pages: state.pages.map((p) =>
          p.id === action.id ? { ...p, rotation: (((p.rotation + 90) % 360) as Rotation) } : p,
        ),
      };
    case "clear":
      return initialState;
  }
}

export const keptPages = (state: State) => state.pages.filter((p) => !p.removed);
