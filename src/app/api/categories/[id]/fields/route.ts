import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireEditor } from "@/lib/auth";
import { bad, handle, notFound, oneOf, readBody, str } from "@/lib/api";
import { FIELD_TYPES, newFieldKey } from "@/lib/fields";
import { optionsInput } from "@/lib/field-input";

type Ctx = { params: Promise<{ id: string }> };

/** Add a field: { label, type, level?, required?, options? } */
export const POST = handle(async (req: NextRequest, { params }: Ctx) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const prisma = await db();
  const { id } = await params;
  const cat = await prisma.category.findUnique({ where: { id }, include: { fields: true } });
  if (!cat) return notFound();
  const body = await readBody(req);
  const label = str(body.label, 80);
  if (!label) return bad("Give the field a name");
  const type = oneOf(body.type, FIELD_TYPES.map((t) => t.value));
  if (!type) return bad("Choose a field type");
  const level = oneOf(body.level, ["work", "edition", "copy"] as const, "work")!;
  if (level === "edition" && !cat.hasEditions) return bad("This category doesn't use editions");
  const options = type === "select" || type === "multiselect" ? optionsInput(body.options ?? []) : [];
  if ((type === "select" || type === "multiselect") && options.length === 0) return bad("Add at least one option");
  const field = await prisma.fieldDefinition.create({
    data: {
      categoryId: id,
      key: newFieldKey(),
      label,
      type,
      level,
      required: body.required === true,
      options: JSON.stringify(options),
      position: Math.max(-1, ...cat.fields.map((f) => f.position)) + 1,
    },
  });
  return NextResponse.json(field, { status: 201 });
});

/** Reorder: { order: [fieldId, …] } */
export const PUT = handle(async (req: NextRequest, { params }: Ctx) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const prisma = await db();
  const { id } = await params;
  const order = (await readBody(req)).order;
  if (!Array.isArray(order)) return bad("Send the new order");
  const fields = await prisma.fieldDefinition.findMany({ where: { categoryId: id }, select: { id: true } });
  const known = new Set(fields.map((f) => f.id));
  const ids = order.filter((x): x is string => typeof x === "string" && known.has(x));
  await prisma.$transaction(ids.map((fid, position) => prisma.fieldDefinition.update({ where: { id: fid }, data: { position } })));
  return NextResponse.json({ ok: true });
});
