import { toWeekDay, type WeekDay } from "home-design";
import { db } from "@/lib/db";

/** App-wide choices (the same on every device), kept in the Setting table. */

const WEEK_START = "week-start";

/** The day weeks start on: Sunday unless changed in Settings → General. */
export async function getWeekStart(): Promise<WeekDay> {
  const prisma = await db();
  return toWeekDay((await prisma.setting.findUnique({ where: { key: WEEK_START } }))?.value ?? null);
}

export async function setWeekStart(day: WeekDay) {
  const prisma = await db();
  const value = String(day);
  await prisma.setting.upsert({ where: { key: WEEK_START }, update: { value }, create: { key: WEEK_START, value } });
}
