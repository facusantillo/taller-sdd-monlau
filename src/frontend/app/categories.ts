/** The fixed list of categories (D-07): API codes and their Spanish labels, in the order of the spec. */
export const CATEGORIES = [
  { code: "MEALS_ALLOWANCE", label: "Dietas" },
  { code: "TRAVEL", label: "Desplazamientos" },
  { code: "OFFICE_SUPPLIES", label: "Material de oficina" },
  { code: "CLIENT_MEALS", label: "Comidas con clientes" },
  { code: "OTHER", label: "Otros" },
] as const;

export type Category = (typeof CATEGORIES)[number]["code"];

/** The Spanish label of a category code; the code itself if it is unknown. */
export function categoryLabel(code: string): string {
  return CATEGORIES.find((c) => c.code === code)?.label ?? code;
}
