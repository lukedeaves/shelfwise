import { db } from "@/lib/db";
import { parseAttributes, parseJson, type Attributes } from "@/lib/fields";
import { placeLabel } from "@/lib/kinds";

/**
 * Read-side queries for pages. Everything returned is plain data, safe to pass
 * to client components (dates as ISO strings).
 */

export interface CopySummary {
  id: string;
  editionId: string;
  editionName: string;
  format: string | null;
  formatPhysical: boolean | null;
  platform: string | null;
  storefront: string | null;
  location: string | null;
  state: string;
  onLoanTo: string | null;
  attributes: Attributes;
}

export interface LibraryWork {
  id: string;
  slug: string;
  title: string;
  sortTitle: string;
  year: number | null;
  cover: string | null;
  categoryId: string;
  status: string | null;
  favourite: boolean;
  rating: number | null;
  attributes: Attributes;
  editionAttributes: Attributes[];
  /** Owned copies only. */
  copies: CopySummary[];
  /** Owned because it is included in an edition you own (e.g. an expansion in a Gold Edition). */
  ownedVia: string[];
  /**
   * Other items with an edition that includes this one. Such an item is part of them: it's
   * left out of the library (search still finds it) and its play counts towards them.
   */
  partOf: string[];
  wanted: boolean;
  wantedPriority: number | null;
  hours: number;
  lastActivity: string | null;
  activityCount: number;
  createdAt: string;
  searchText: string;
}

const copyInclude = {
  format: true,
  platform: true,
  storefront: true,
  location: true,
  // No `take` or `orderBy` here: Prisma can't split a nested list query that has either
  // into chunks, so past about 1,000 copies it goes over SQLite's 999-parameter limit.
  // A copy has at most one loan that hasn't been returned anyway.
  loans: { where: { returnedOn: null } },
} as const;

type CopyRow = {
  id: string;
  editionId: string;
  state: string;
  attributes: string;
  syncedMinutes: number | null;
  lastPlayedAt: Date | null;
  format: { name: string; physical: boolean } | null;
  platform: { name: string } | null;
  storefront: { name: string } | null;
  location: { name: string } | null;
  loans: { borrower: string }[];
};

function copySummary(c: CopyRow, editionName: string): CopySummary {
  return {
    id: c.id,
    editionId: c.editionId,
    editionName,
    format: c.format?.name ?? null,
    formatPhysical: c.format?.physical ?? null,
    platform: c.platform?.name ?? null,
    storefront: c.storefront?.name ?? null,
    location: c.location?.name ?? null,
    state: c.state,
    onLoanTo: c.loans[0]?.borrower ?? null,
    attributes: parseAttributes(c.attributes),
  };
}

/** Sum of logged minutes and last activity per work. */
async function activityTotals() {
  const prisma = await db();
  const rows = await prisma.activity.groupBy({
    by: ["workId"],
    _sum: { minutes: true },
    _max: { date: true },
    _count: { _all: true },
  });
  return new Map(rows.map((r) => [r.workId, { minutes: r._sum.minutes ?? 0, last: r._max.date, count: r._count._all }]));
}

/** Everything in the library. Without `includePrivate`, your notes aren't searchable. */
export async function getLibrary({ includePrivate = true }: { includePrivate?: boolean } = {}): Promise<LibraryWork[]> {
  const prisma = await db();
  const [works, totals] = await Promise.all([
    prisma.work.findMany({
      include: {
        editions: { include: { copies: { include: copyInclude }, contents: { select: { workId: true } } } },
        wishlist: { where: { fulfilledAt: null }, select: { priority: true } },
        includedIn: { include: { edition: { include: { work: { select: { id: true, title: true } }, copies: { where: { state: "owned" }, select: { id: true } } } } } },
      },
      orderBy: { sortTitle: "asc" },
    }),
    activityTotals(),
  ]);

  // Each item's own play, before adding in what its editions include
  const own = new Map(
    works.map((w) => {
      const t = totals.get(w.id);
      const copies = w.editions.flatMap((e) => e.copies);
      const synced = copies.reduce((s, c) => s + (c.syncedMinutes ?? 0), 0);
      const dates = [t?.last, ...copies.map((c) => c.lastPlayedAt)].filter((d): d is Date => Boolean(d));
      return [w.id, { hours: w.hoursOffset + ((t?.minutes ?? 0) + synced) / 60, last: dates.sort((a, b) => b.getTime() - a.getTime())[0] ?? null, count: t?.count ?? 0 }];
    }),
  );

  return works.map((w) => {
    const included = [...new Set(w.editions.flatMap((e) => e.contents.map((c) => c.workId)))].filter((id) => id !== w.id);
    const stats = [w.id, ...included].map((id) => own.get(id)).filter((x) => x !== undefined);
    const hours = stats.reduce((s, x) => s + x.hours, 0);
    const last = stats.map((x) => x.last).filter((d): d is Date => Boolean(d)).sort((a, b) => b.getTime() - a.getTime())[0] ?? null;
    const activityCount = stats.reduce((s, x) => s + x.count, 0);
    const allCopies = w.editions.flatMap((e) => e.copies.map((c) => ({ row: c, edition: e })));
    const owned = allCopies.filter((c) => c.row.state === "owned");
    const attributes = parseAttributes(w.attributes);
    const editionAttributes = w.editions.map((e) => parseAttributes(e.attributes));
    const ownedVia = w.includedIn
      .filter((ic) => ic.edition.copies.length > 0)
      .map((ic) => `${ic.edition.work.title}${ic.edition.name && ic.edition.name !== "Standard" ? ` (${ic.edition.name})` : ""}`);
    const searchText = [
      w.title,
      w.description ?? "",
      includePrivate ? (w.notes ?? "") : "",
      ...Object.values(attributes).flat().map(String),
      ...w.editions.flatMap((e) => [e.name, e.isbn ?? ""]),
    ]
      .join(" \u0001 ")
      .toLowerCase();
    return {
      id: w.id,
      slug: w.slug,
      title: w.title,
      sortTitle: w.sortTitle,
      year: w.year,
      cover: w.cover,
      categoryId: w.categoryId,
      status: w.status,
      favourite: w.favourite,
      rating: w.rating,
      attributes,
      editionAttributes,
      copies: owned.map((c) => copySummary(c.row, c.edition.name)),
      ownedVia,
      partOf: [...new Set(w.includedIn.filter((ic) => ic.edition.work.id !== w.id).map((ic) => ic.edition.work.title))],
      wanted: w.wishlist.length > 0,
      wantedPriority: w.wishlist.length ? Math.min(...w.wishlist.map((x) => x.priority)) : null,
      hours,
      lastActivity: last ? last.toISOString() : null,
      activityCount,
      createdAt: w.createdAt.toISOString(),
      searchText,
    };
  });
}

// ─── One work ──────────────────────────────────────────────────────────────

export interface WorkRef {
  id: string;
  slug: string;
  title: string;
  year: number | null;
  cover: string | null;
  categoryId: string;
  status: string | null;
  owned: boolean;
  wanted: boolean;
}

const refSelect = {
  id: true,
  slug: true,
  title: true,
  year: true,
  cover: true,
  categoryId: true,
  status: true,
  editions: { select: { copies: { where: { state: "owned" }, select: { id: true } } } },
  includedIn: { select: { edition: { select: { copies: { where: { state: "owned" }, select: { id: true } } } } } },
  wishlist: { where: { fulfilledAt: null }, select: { id: true } },
} as const;

type RefRow = {
  id: string;
  slug: string;
  title: string;
  year: number | null;
  cover: string | null;
  categoryId: string;
  status: string | null;
  editions: { copies: { id: string }[] }[];
  includedIn: { edition: { copies: { id: string }[] } }[];
  wishlist: { id: string }[];
};

function toRef(w: RefRow): WorkRef {
  return {
    id: w.id,
    slug: w.slug,
    title: w.title,
    year: w.year,
    cover: w.cover,
    categoryId: w.categoryId,
    status: w.status,
    owned: w.editions.some((e) => e.copies.length > 0) || w.includedIn.some((i) => i.edition.copies.length > 0),
    wanted: w.wishlist.length > 0,
  };
}

export async function getWorkRefs(ids: string[]): Promise<WorkRef[]> {
  const prisma = await db();
  const rows = await prisma.work.findMany({ where: { id: { in: ids } }, select: refSelect });
  return rows.map(toRef);
}

/**
 * One work with everything about it. Without `includePrivate`, your notes and
 * what you paid are left out (visitors who aren't signed in).
 */
export async function getWorkDetail(slug: string, { includePrivate = true }: { includePrivate?: boolean } = {}) {
  const prisma = await db();
  const w = await prisma.work.findUnique({
    where: { slug },
    include: {
      category: { include: { fields: true } },
      editions: {
        include: {
          copies: { include: { ...copyInclude, loans: { orderBy: { lentOn: "desc" } } }, orderBy: { createdAt: "asc" } },
          contents: { include: { work: { select: refSelect } } },
        },
        orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
      },
      relationsFrom: { include: { to: { select: refSelect } } },
      relationsTo: { include: { from: { select: refSelect } } },
      seriesEntries: {
        include: {
          series: {
            include: { entries: { include: { work: { select: refSelect } }, orderBy: { position: "asc" } } },
          },
        },
      },
      includedIn: { include: { edition: { include: { work: { select: refSelect }, copies: { where: { state: "owned" }, select: { id: true } } } } } },
      activities: { include: { copy: { include: { edition: true, storefront: true, platform: true, format: true } } }, orderBy: { date: "desc" } },
      wishlist: { where: { fulfilledAt: null }, include: { edition: true, platform: true, storefront: true, format: true }, orderBy: { priority: "asc" } },
      addOns: { orderBy: [{ kind: "asc" }, { name: "asc" }] },
    },
  });
  if (!w) return null;

  const loggedMinutes = w.activities.reduce((s, a) => s + (a.minutes ?? 0), 0);
  const allCopies = w.editions.flatMap((e) => e.copies);
  const syncedMinutes = allCopies.reduce((s, c) => s + (c.syncedMinutes ?? 0), 0);
  const lastDates = [w.activities[0]?.date, ...allCopies.map((c) => c.lastPlayedAt)].filter((d): d is Date => Boolean(d));
  // Items its editions include (a Gold Edition's expansion) are part of it, so their play counts here too
  const includedIds = [...new Set(w.editions.flatMap((e) => e.contents.map((c) => c.work.id)))].filter((id) => id !== w.id);
  const includedRows = includedIds.length
    ? await prisma.work.findMany({
        where: { id: { in: includedIds } },
        select: {
          id: true,
          slug: true,
          title: true,
          hoursOffset: true,
          editions: { select: { copies: { select: { syncedMinutes: true, lastPlayedAt: true } } } },
          activities: { select: { minutes: true, date: true } },
        },
        orderBy: { sortTitle: "asc" },
      })
    : [];
  const includedPlay = includedRows.map((x) => {
    const copies = x.editions.flatMap((e) => e.copies);
    const minutes = x.activities.reduce((s, a) => s + (a.minutes ?? 0), 0) + copies.reduce((s, c) => s + (c.syncedMinutes ?? 0), 0);
    const dates = [...x.activities.map((a) => a.date), ...copies.map((c) => c.lastPlayedAt)].filter((d): d is Date => Boolean(d));
    return { slug: x.slug, title: x.title, hours: x.hoursOffset + minutes / 60, last: dates.sort((a, b) => b.getTime() - a.getTime())[0] ?? null, count: x.activities.length };
  });
  for (const p of includedPlay) if (p.last) lastDates.push(p.last);
  const lastActivity = lastDates.sort((a, b) => b.getTime() - a.getTime())[0] ?? null;
  const ownHours = w.hoursOffset + (loggedMinutes + syncedMinutes) / 60;

  return {
    id: w.id,
    slug: w.slug,
    title: w.title,
    year: w.year,
    description: w.description,
    cover: w.cover,
    notes: includePrivate ? w.notes : null,
    rating: w.rating,
    favourite: w.favourite,
    status: w.status,
    hoursOffset: w.hoursOffset,
    achievementsDone: w.achievementsDone,
    achievementsTotal: w.achievementsTotal,
    attributes: parseAttributes(w.attributes),
    categoryId: w.categoryId,
    createdAt: w.createdAt.toISOString(),
    /** Including what its editions include; `ownHours` is this item's alone */
    hours: ownHours + includedPlay.reduce((s, p) => s + p.hours, 0),
    ownHours,
    /** Play from items its editions include, which counts towards this one */
    includedPlay: includedPlay.filter((p) => p.hours > 0 || p.count > 0).map(({ slug, title, hours }) => ({ slug, title, hours })),
    loggedMinutes,
    syncedMinutes,
    lastActivity: lastActivity?.toISOString() ?? null,
    editions: w.editions.map((e) => ({
      id: e.id,
      name: e.name,
      isDefault: e.isDefault,
      releaseDate: e.releaseDate,
      isbn: e.isbn,
      cover: e.cover,
      attributes: parseAttributes(e.attributes),
      contents: e.contents.map((c) => ({ id: c.id, work: toRef(c.work) })),
      copies: e.copies.map((c) => ({
        id: c.id,
        formatId: c.formatId,
        platformId: c.platformId,
        storefrontId: c.storefrontId,
        locationId: c.locationId,
        format: c.format?.name ?? null,
        formatPhysical: c.format?.physical ?? null,
        platform: c.platform?.name ?? null,
        storefront: c.storefront?.name ?? null,
        location: c.location?.name ?? null,
        condition: c.condition,
        state: c.state,
        acquiredOn: c.acquiredOn?.toISOString() ?? null,
        price: includePrivate ? c.price : null,
        source: c.source,
        notes: c.notes,
        photos: parseJson<string[]>(c.photos, []),
        attributes: parseAttributes(c.attributes),
        externalSource: c.externalSource,
        externalId: c.externalId,
        syncedMinutes: c.syncedMinutes,
        lastPlayedAt: c.lastPlayedAt?.toISOString() ?? null,
        missingFromSource: c.missingFromSource,
        detailsFetchedAt: c.detailsFetchedAt?.toISOString() ?? null,
        loans: c.loans.map((l) => ({
          id: l.id,
          borrower: l.borrower,
          lentOn: l.lentOn.toISOString(),
          dueOn: l.dueOn?.toISOString() ?? null,
          returnedOn: l.returnedOn?.toISOString() ?? null,
          note: l.note,
        })),
      })),
    })),
    addOns: w.addOns.map((a) => ({ id: a.id, name: a.name, kind: a.kind, owned: a.owned, steamAppId: a.steamAppId, notes: a.notes })),
    relations: [
      ...w.relationsFrom.map((r) => ({ id: r.id, type: r.type, direction: "from" as const, work: toRef(r.to) })),
      ...w.relationsTo.map((r) => ({ id: r.id, type: r.type, direction: "to" as const, work: toRef(r.from) })),
    ],
    series: w.seriesEntries.map((se) => ({
      entryId: se.id,
      id: se.series.id,
      name: se.series.name,
      slug: se.series.slug,
      label: se.label,
      entries: se.series.entries.map((e) => ({ id: e.id, label: e.label, work: toRef(e.work) })),
    })),
    includedIn: w.includedIn.map((i) => ({
      editionName: i.edition.name,
      editionIsDefault: i.edition.isDefault,
      owned: i.edition.copies.length > 0,
      work: toRef(i.edition.work),
    })),
    activities: w.activities.map((a) => ({
      id: a.id,
      date: a.date.toISOString(),
      minutes: a.minutes,
      note: a.note,
      completed: a.completed,
      where: a.copy ? copyLabel(a.copy) : placeLabel(a.place),
    })),
    wishlist: w.wishlist.map((x) => ({
      id: x.id,
      priority: x.priority,
      maxPrice: x.maxPrice,
      note: x.note,
      editionId: x.editionId,
      platformId: x.platformId,
      storefrontId: x.storefrontId,
      formatId: x.formatId,
      edition: x.edition?.name ?? null,
      platform: x.platform?.name ?? null,
      storefront: x.storefront?.name ?? null,
      format: x.format?.name ?? null,
      createdAt: x.createdAt.toISOString(),
    })),
  };
}

export type WorkDetail = NonNullable<Awaited<ReturnType<typeof getWorkDetail>>>;

export function copyLabel(c: {
  edition?: { name: string; isDefault: boolean } | null;
  storefront?: { name: string } | null;
  platform?: { name: string } | null;
  format?: { name: string } | null;
}): string {
  const parts = [c.storefront?.name, c.platform?.name, c.format?.name].filter(Boolean);
  if (c.edition && !c.edition.isDefault && c.edition.name) parts.unshift(c.edition.name);
  return parts.join(" · ") || "Copy";
}

// ─── Series ────────────────────────────────────────────────────────────────

export interface SeriesView {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  entries: { id: string; label: string | null; position: number; work: WorkRef }[];
}

export async function getAllSeries(): Promise<SeriesView[]> {
  const prisma = await db();
  const rows = await prisma.series.findMany({
    include: { entries: { include: { work: { select: refSelect } }, orderBy: { position: "asc" } } },
    orderBy: { name: "asc" },
  });
  return rows.map((s) => ({
    id: s.id,
    name: s.name,
    slug: s.slug,
    description: s.description,
    entries: s.entries.map((e) => ({ id: e.id, label: e.label, position: e.position, work: toRef(e.work) })),
  }));
}

export async function getSeries(slug: string): Promise<SeriesView | null> {
  const prisma = await db();
  const s = await prisma.series.findUnique({
    where: { slug },
    include: { entries: { include: { work: { select: refSelect } }, orderBy: { position: "asc" } } },
  });
  if (!s) return null;
  return {
    id: s.id,
    name: s.name,
    slug: s.slug,
    description: s.description,
    entries: s.entries.map((e) => ({ id: e.id, label: e.label, position: e.position, work: toRef(e.work) })),
  };
}

// ─── Wishlist ──────────────────────────────────────────────────────────────

export async function getWishlist() {
  const prisma = await db();
  const rows = await prisma.wishlistItem.findMany({
    where: { fulfilledAt: null },
    include: {
      work: { select: { ...refSelect, editions: { select: { id: true, name: true, isDefault: true, copies: { where: { state: "owned" }, select: { id: true } } } } } },
      edition: true,
      platform: true,
      storefront: true,
      format: true,
    },
    orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
  });
  return rows.map((x) => ({
    id: x.id,
    priority: x.priority,
    maxPrice: x.maxPrice,
    note: x.note,
    createdAt: x.createdAt.toISOString(),
    editionId: x.editionId,
    platformId: x.platformId,
    storefrontId: x.storefrontId,
    formatId: x.formatId,
    wanted: [x.edition && !x.edition.isDefault ? x.edition.name : null, x.storefront?.name, x.platform?.name, x.format?.name].filter(Boolean).join(" · "),
    work: toRef(x.work),
    editions: x.work.editions.map((e) => ({ id: e.id, name: e.name, isDefault: e.isDefault })),
  }));
}

export type WishlistEntry = Awaited<ReturnType<typeof getWishlist>>[number];

/** Works in a series that you don't own and haven't wishlisted: the gaps. */
export async function getSeriesGaps() {
  const all = await getAllSeries();
  const seen = new Set<string>();
  const gaps: { series: { name: string; slug: string }; position: number; work: WorkRef }[] = [];
  for (const s of all) {
    s.entries.forEach((e, i) => {
      if (!e.work.owned && !e.work.wanted && !seen.has(e.work.id)) {
        seen.add(e.work.id);
        gaps.push({ series: { name: s.name, slug: s.slug }, position: i + 1, work: e.work });
      }
    });
  }
  return gaps;
}

// ─── Activity and loans ────────────────────────────────────────────────────

export async function getRecentActivity(limit = 300) {
  const prisma = await db();
  const rows = await prisma.activity.findMany({
    include: { work: { select: refSelect }, copy: { include: { edition: true, storefront: true, platform: true, format: true } } },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    take: limit,
  });
  return rows.map((a) => ({
    id: a.id,
    date: a.date.toISOString(),
    minutes: a.minutes,
    note: a.note,
    completed: a.completed,
    where: a.copy ? copyLabel(a.copy) : placeLabel(a.place),
    work: toRef(a.work),
  }));
}

export async function getOpenLoans() {
  const prisma = await db();
  const rows = await prisma.loan.findMany({
    where: { returnedOn: null },
    include: { copy: { include: { edition: { include: { work: { select: refSelect } } }, storefront: true, platform: true, format: true } } },
    orderBy: { lentOn: "asc" },
  });
  return rows.map((l) => ({
    id: l.id,
    borrower: l.borrower,
    lentOn: l.lentOn.toISOString(),
    dueOn: l.dueOn?.toISOString() ?? null,
    overdue: Boolean(l.dueOn && l.dueOn.getTime() < Date.now()),
    note: l.note,
    copyLabel: copyLabel({ ...l.copy, edition: l.copy.edition }),
    work: toRef(l.copy.edition.work),
  }));
}
