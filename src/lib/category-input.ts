import { InputError, oneOf, str } from "@/lib/api";
import { CATEGORY_ICONS } from "@/lib/icons";
import { isPaletteName } from "@/lib/palette";
import { COVER_SHAPES } from "@/lib/kinds";

/** Category settings from a request body (only keys present are returned). */
export function categoryData(body: Record<string, unknown>, builtin: boolean) {
  const data: Record<string, unknown> = {};
  if ("name" in body) {
    const name = str(body.name, 60);
    if (!name) throw new InputError("Give the category a name");
    data.name = name;
  }
  if ("singular" in body) data.singular = str(body.singular, 60) ?? data.name ?? null;
  if ("icon" in body) {
    if (typeof body.icon !== "string" || !(body.icon in CATEGORY_ICONS)) throw new InputError("Choose an icon from the list");
    data.icon = body.icon;
  }
  if ("color" in body) {
    if (!isPaletteName(body.color)) throw new InputError("Choose a colour from the list");
    data.color = body.color;
  }
  if ("coverShape" in body) data.coverShape = oneOf(body.coverShape, COVER_SHAPES.map((s) => s.value), "portrait");
  if ("archived" in body) data.archived = body.archived === true;
  if ("inEverything" in body) data.inEverything = body.inEverything === true;
  if (!builtin) {
    for (const k of ["hasEditions", "hasSeries", "hasActivity", "hasStatus"] as const) if (k in body) data[k] = body[k] === true;
    if ("activityVerb" in body) data.activityVerb = str(body.activityVerb, 30)?.toLowerCase() ?? null;
  }
  return data;
}
