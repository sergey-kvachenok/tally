type Placed = { readonly id: string; readonly position: number };

/**
 * The order of rows that have a place: the sets of an exercise or of a card, the cards of a workout. By
 * place, a tie by id (decisions/commands.md, "Order ties break by id").
 */
export const inPlaceOrder = (a: Placed, b: Placed): number =>
  a.position - b.position || (a.id < b.id ? -1 : 1);
