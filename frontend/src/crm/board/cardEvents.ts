import { createContext, type KeyboardEvent, type PointerEvent } from "react";

/** How a card hands a press to the board, which picks the card up. */
export type CardEvents = {
  onPointerDown: (event: PointerEvent<HTMLElement>) => void;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
};

// One value for the whole drag, so passing it on never re-renders a card.
export const CardEventsContext = createContext<CardEvents | undefined>(undefined);
