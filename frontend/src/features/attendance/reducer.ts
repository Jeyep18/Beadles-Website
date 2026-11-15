import type { Draft, Marks, Mark } from "./model";
export interface DraftState {
  confirmed: Draft;
  marks: Marks;
  selected: string[];
  undo: Marks[];
  edit: number;
  savedEdit: number;
}
export type DraftAction =
  | { type: "mark"; ids: string[]; mark: Mark }
  | { type: "select"; id: string }
  | { type: "clear" }
  | { type: "undo" }
  | { type: "confirmed"; draft: Draft; edit: number }
  | { type: "restore"; draft: Draft };
export function initialDraft(draft: Draft): DraftState {
  return {
    confirmed: draft,
    marks: { ...draft.marks },
    selected: [],
    undo: [],
    edit: 0,
    savedEdit: 0,
  };
}
export function draftReducer(
  state: DraftState,
  action: DraftAction,
): DraftState {
  switch (action.type) {
    case "restore":
      return initialDraft(action.draft);
    case "confirmed":
      return { ...state, confirmed: action.draft, savedEdit: action.edit };
    case "select":
      return {
        ...state,
        selected: state.selected.includes(action.id)
          ? state.selected.filter((id) => id !== action.id)
          : [...state.selected, action.id],
      };
    case "clear":
      return { ...state, selected: [] };
    case "undo": {
      const marks = state.undo.at(-1);
      return marks
        ? {
            ...state,
            marks,
            undo: state.undo.slice(0, -1),
            edit: state.edit + 1,
          }
        : state;
    }
    case "mark": {
      const marks = { ...state.marks };
      for (const id of action.ids)
        if (Object.hasOwn(marks, id)) marks[id] = action.mark;
      if (JSON.stringify(marks) === JSON.stringify(state.marks)) return state;
      return {
        ...state,
        marks,
        undo: [...state.undo.slice(-19), state.marks],
        edit: state.edit + 1,
      };
    }
  }
}
