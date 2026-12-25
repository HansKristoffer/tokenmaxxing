/** Whether an event is meant for a text field, so the game's own keys leave it alone. */
export const typing = (e: Event): boolean =>
  e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
