type Span = { readonly top: number; readonly bottom: number };
type Viewport = { readonly offset: number; readonly height: number };

/** The scroll offset nearest to the present one that shows `field` with `margin` around it. */
export const offsetToReveal = (
  field: Span,
  { offset, height }: Viewport,
  margin: number,
): number => {
  const lowest = field.bottom + margin - height;
  const highest = Math.max(0, field.top - margin);
  // A field taller than what is left shows its beginning.
  return Math.min(Math.max(offset, lowest), highest);
};
