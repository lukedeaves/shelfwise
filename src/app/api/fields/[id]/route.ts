import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireEditor } from "@/lib/auth";
import { bad, handle, notFound, readBody, str } from "@/lib/api";
import { parseJson, type FieldOption } from "@/lib/fields";
import { optionsInput } from "@/lib/field-input";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Change a field: { label?, required?, options?, archived?, type? }.
 * Stored values are keyed by the field's fixed key, so none of this rewrites data.
 * The type can only switch between text and long text, or one and several picks.
 */
export const PATCH = handle(async (req: NextRequest, { params }: Ctx) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const prisma = await db();
  const { id } = await params;
  const field = await prisma.fieldDefinition.findUnique({ where: { id } });
  if (!field) return notFound();
  const body = await readBody(req);
  const data: Record<string, unknown> = {};
  if ("label" in body) {
    const label = str(body.label, 80);
    if (!label) return bad("Give the field a name");
    data.label = label;
  }
  if ("required" in body) data.required = body.required === true;
  if ("archived" in body) data.archived = body.archived === true;
  if ("type" in body && body.type !== field.type) {
    const compatible = [
      ["text", "longtext"],
      ["select", "multiselect"],
    ].some((pair) => pair.includes(field.type) && pair.includes(String(body.type)));
    if (!compatible) return bad("A field's type can only switch between text and long text, or one and several picks");
    if (field.type === "multiselect") return bad("Switching from several picks to one could lose values, so it isn't allowed");
    data.type = body.type;
  }
  if ("options" in body) {
    if (field.type !== "select" && field.type !== "multiselect") return bad("Only pick-lists have options");
    const options = optionsInput(body.options, parseJson<FieldOption[]>(field.options, []));
    if (options.length === 0) return bad("Keep at least one option");
    data.options = JSON.stringify(options);
  }
  const updated = await prisma.fieldDefinition.update({ where: { id }, data });
  return NextResponse.json(updated);
});

/** "Deleting" a field archives it: its values are kept and come back if you restore it. */
export const DELETE = handle(async (_req: NextRequest, { params }: Ctx) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const prisma = await db();
  const { id } = await params;
  const updated = await prisma.fieldDefinition.update({ where: { id }, data: { archived: true } });
  return NextResponse.json(updated);
});
