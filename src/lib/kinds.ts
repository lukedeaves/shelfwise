import type { FieldDef } from "./fields";

/**
 * Built-in categories. Each is created in the database automatically the first
 * time the app runs (see ensureSetup in db.ts), and its key links it to the
 * behaviour here: fixed fields, activity wording, platforms and storefronts,
 * and which online lookups apply. Name, icon and colour can still be changed
 * in Settings, and you can add your own fields to them.
 */

export type BuiltinKey = "video-game" | "board-game" | "film-tv" | "music" | "book";

export interface BuiltinKind {
  key: BuiltinKey;
  name: string;
  singular: string;
  slug: string;
  icon: string;
  color: string;
  coverShape: CoverShape;
  verb: string; // past tense: "played"
  verbNow: string; // "Play"
  hasEditions: boolean;
  hasSeries: boolean;
  hasActivity: boolean;
  hasStatus: boolean;
  /** Progress is measured in hours (games) rather than just "done". */
  tracksHours: boolean;
  /** Fields defined in code; keys are prefixed "b_" so they never clash with yours. */
  fields: FieldDef[];
}

export type CoverShape = "portrait" | "poster" | "square" | "landscape";

const f = (
  key: string,
  label: string,
  type: FieldDef["type"],
  level: FieldDef["level"] = "work",
  options: string[] = [],
): FieldDef => ({
  id: `builtin:${key}`,
  key: `b_${key}`,
  label,
  type,
  level,
  options: options.map((o) => ({ id: o.toLowerCase().replace(/[^a-z0-9]+/g, "-"), label: o })),
  required: false,
  archived: false,
  builtin: true,
});

export const BUILTIN_KINDS: Record<BuiltinKey, BuiltinKind> = {
  "video-game": {
    key: "video-game",
    name: "Video games",
    singular: "Video game",
    slug: "video-games",
    icon: "Gamepad2",
    color: "violet",
    coverShape: "portrait",
    verb: "played",
    verbNow: "Play",
    hasEditions: true,
    hasSeries: true,
    hasActivity: true,
    hasStatus: true,
    tracksHours: true,
    fields: [f("developer", "Developer", "text"), f("publisher", "Publisher", "text"), f("genres", "Genres", "tags")],
  },
  "board-game": {
    key: "board-game",
    name: "Board games",
    singular: "Board game",
    slug: "board-games",
    icon: "Dices",
    color: "green",
    coverShape: "square",
    verb: "played",
    verbNow: "Play",
    hasEditions: true,
    hasSeries: true,
    hasActivity: true,
    hasStatus: true,
    tracksHours: false,
    fields: [
      f("designer", "Designer", "text"),
      f("publisher", "Publisher", "text"),
      f("playersMin", "Players (min)", "number"),
      f("playersMax", "Players (max)", "number"),
      f("playTime", "Play time (minutes)", "number"),
      f("genres", "Genres", "tags"),
    ],
  },
  "film-tv": {
    key: "film-tv",
    name: "Films & TV",
    singular: "Film or TV series",
    slug: "films-tv",
    icon: "Clapperboard",
    color: "red",
    coverShape: "poster",
    verb: "watched",
    verbNow: "Watch",
    hasEditions: true,
    hasSeries: true,
    hasActivity: true,
    hasStatus: true,
    tracksHours: false,
    fields: [
      f("type", "Type", "select", "work", ["Film", "TV series", "Documentary", "Short"]),
      f("director", "Director / creator", "text"),
      f("cast", "Cast", "tags"),
      f("runtime", "Runtime (minutes)", "number"),
      f("seasons", "Seasons", "number"),
      f("genres", "Genres", "tags"),
      f("region", "Region", "text", "edition"),
      f("discs", "Discs", "number", "edition"),
    ],
  },
  music: {
    key: "music",
    name: "Music",
    singular: "Album",
    slug: "music",
    icon: "Disc3",
    color: "teal",
    coverShape: "square",
    verb: "listened",
    verbNow: "Listen",
    hasEditions: true,
    hasSeries: false,
    hasActivity: true,
    hasStatus: false,
    tracksHours: false,
    fields: [
      f("artist", "Artist", "text"),
      f("genres", "Genres", "tags"),
      f("tracks", "Track list", "longtext"),
      f("label", "Record label", "text", "edition"),
    ],
  },
  book: {
    key: "book",
    name: "Books",
    singular: "Book",
    slug: "books",
    icon: "BookOpen",
    color: "amber",
    coverShape: "poster",
    verb: "read",
    verbNow: "Read",
    hasEditions: true,
    hasSeries: true,
    hasActivity: true,
    hasStatus: true,
    tracksHours: false,
    fields: [
      f("author", "Author", "text"),
      f("genres", "Genres", "tags"),
      f("publisher", "Publisher", "text", "edition"),
      f("pages", "Pages", "number", "edition"),
    ],
  },
};

export const BUILTIN_ORDER: BuiltinKey[] = ["video-game", "board-game", "film-tv", "music", "book"];

export function builtinKind(key: string | null | undefined): BuiltinKind | undefined {
  return key && key in BUILTIN_KINDS ? BUILTIN_KINDS[key as BuiltinKey] : undefined;
}

/** Starting lookup lists, keyed by the built-in categories they apply to. */
export const DEFAULT_LISTS: {
  platforms: [string, BuiltinKey[]][];
  storefronts: [string, BuiltinKey[]][];
  formats: [string, BuiltinKey[], boolean][];
  locations: string[];
} = {
  platforms: [
    ["PC", ["video-game"]],
    ["PlayStation 5", ["video-game"]],
    ["PlayStation 4", ["video-game"]],
    ["PlayStation 3", ["video-game"]],
    ["Xbox Series X|S", ["video-game"]],
    ["Xbox One", ["video-game"]],
    ["Xbox 360", ["video-game"]],
    ["Nintendo Switch 2", ["video-game"]],
    ["Nintendo Switch", ["video-game"]],
    ["Mobile", ["video-game"]],
  ],
  storefronts: [
    ["Steam", ["video-game"]],
    ["GOG", ["video-game"]],
    ["Epic Games Store", ["video-game"]],
    ["PlayStation Store", ["video-game"]],
    ["Xbox Store", ["video-game"]],
    ["Nintendo eShop", ["video-game"]],
    ["EA app", ["video-game"]],
    ["Ubisoft Connect", ["video-game"]],
    ["Battle.net", ["video-game"]],
    ["itch.io", ["video-game"]],
    ["Apple TV", ["film-tv"]],
    ["Amazon Prime Video", ["film-tv"]],
    ["Bandcamp", ["music"]],
    ["Kindle", ["book"]],
    ["Retail", ["video-game", "board-game", "film-tv", "music", "book"]],
  ],
  formats: [
    ["Digital", ["video-game", "film-tv", "music"], false],
    ["Disc", ["video-game"], true],
    ["Cartridge", ["video-game"], true],
    ["Boxed", ["video-game", "board-game"], true],
    ["DVD", ["film-tv"], true],
    ["Blu-ray", ["film-tv"], true],
    ["4K Blu-ray", ["film-tv"], true],
    ["VHS", ["film-tv"], true],
    ["CD", ["music"], true],
    ["Vinyl", ["music"], true],
    ["Cassette", ["music"], true],
    ["Hardback", ["book"], true],
    ["Paperback", ["book"], true],
    ["eBook", ["book"], false],
    ["Audiobook", ["book"], false],
  ],
  locations: ["Living room", "Bedroom", "Loft", "Office"],
};

export const PLAY_STATUSES = [
  { value: "backlog", label: "Not started" },
  { value: "playing", label: "In progress" },
  { value: "finished", label: "Finished" },
  { value: "abandoned", label: "Abandoned" },
  { value: "not-interested", label: "Not interested" },
] as const;

export type PlayStatus = (typeof PLAY_STATUSES)[number]["value"];

/** Status labels using the category's own verb where it reads better. */
export function statusLabel(status: string | null | undefined, verb?: string | null): string {
  if (!status) return "No status";
  if (status === "playing") {
    const now: Record<string, string> = { played: "Playing", watched: "Watching", read: "Reading", listened: "Listening" };
    return (verb && now[verb]) || "In progress";
  }
  return PLAY_STATUSES.find((s) => s.value === status)?.label ?? status;
}

export const CONDITIONS = [
  { value: "sealed", label: "Sealed" },
  { value: "mint", label: "Mint" },
  { value: "very-good", label: "Very good" },
  { value: "good", label: "Good" },
  { value: "fair", label: "Fair" },
  { value: "poor", label: "Poor" },
] as const;

export const COPY_STATES = [
  { value: "owned", label: "Owned" },
  { value: "sold", label: "Sold" },
  { value: "given-away", label: "Given away" },
  { value: "lost", label: "Lost" },
] as const;

/**
 * Links between items. Some things have a better home and so aren't links: sequels go in a
 * series (which keeps the order), DLC and expansions in an item's add-ons, and anything an
 * edition comes with (a Gold Edition's expansion) in that edition's contents.
 */
export const RELATION_TYPES = [
  { value: "remaster", label: "Remaster of", inverse: "Remasters" },
  { value: "remake", label: "Remake of", inverse: "Remakes" },
  { value: "season", label: "Season of", inverse: "Seasons" },
  { value: "spin-off", label: "Spin-off of", inverse: "Spin-offs" },
  { value: "soundtrack", label: "Soundtrack of", inverse: "Soundtracks" },
  { value: "adaptation", label: "Adaptation of", inverse: "Adaptations" },
] as const;

/** Extras kept on an item's page instead of being items of their own. */
export const ADD_ON_KINDS = [
  { value: "dlc", label: "DLC" },
  { value: "expansion", label: "Expansion" },
  { value: "soundtrack", label: "Soundtrack" },
  { value: "other", label: "Other" },
] as const;

export const addOnKindLabel = (kind: string) => ADD_ON_KINDS.find((k) => k.value === kind)?.label ?? "Other";

/** Built-in categories whose items get an Add-ons panel (others show it once they have some). */
export const ADD_ON_CATEGORIES: string[] = ["video-game", "board-game"];

export const COVER_SHAPES: { value: CoverShape; label: string; ratio: string }[] = [
  { value: "portrait", label: "Box (3:4)", ratio: "3 / 4" },
  { value: "poster", label: "Poster or book (2:3)", ratio: "2 / 3" },
  { value: "square", label: "Square", ratio: "1 / 1" },
  { value: "landscape", label: "Landscape (4:3)", ratio: "4 / 3" },
];

export function coverRatio(shape: string): string {
  return COVER_SHAPES.find((s) => s.value === shape)?.ratio ?? "3 / 4";
}

/**
 * Where something was watched, played, read or listened to when it wasn't your
 * own copy. "kinds" limits a place to the built-in categories it makes sense
 * for; places without it suit every category.
 */
export const PLACES: { value: string; label: string; kinds?: string[] }[] = [
  { value: "cinema", label: "At the cinema", kinds: ["film-tv"] },
  { value: "streaming", label: "Streaming", kinds: ["film-tv", "music", "video-game"] },
  { value: "tv", label: "On TV", kinds: ["film-tv"] },
  { value: "live", label: "Live", kinds: ["music"] },
  { value: "library", label: "From a library", kinds: ["book", "film-tv", "music"] },
  { value: "borrowed", label: "Borrowed" },
  { value: "friend", label: "At a friend's" },
  { value: "other", label: "Somewhere else" },
];

export function placesFor(categoryKey: string | null | undefined) {
  return PLACES.filter((p) => !p.kinds || (categoryKey ? p.kinds.includes(categoryKey) : false));
}

export function placeLabel(place: string | null | undefined): string | null {
  return place ? (PLACES.find((p) => p.value === place)?.label ?? null) : null;
}

/** "I've watched it", "I've listened to it"… */
export function seenPhrase(verb: string): string {
  return `I've ${verb === "listened" ? "listened to" : verb} it`;
}
