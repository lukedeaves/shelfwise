import { db } from "@/lib/db";
import { LookupError } from "@/lib/lookup/types";
import { fillFromSteam } from "@/lib/steam-details";

/**
 * "Fill in missing details": looks up every Steam copy that hasn't been looked up yet,
 * in the background, at the pace the Steam store allows (about 40 games a minute).
 * It runs inside the app, so it stops if the app restarts; starting it again carries on
 * from where it got to, since finished copies are marked.
 */

export interface DetailsJob {
  running: boolean;
  total: number;
  done: number;
  /** Items that had something filled in */
  filled: number;
  failed: number;
  error: string | null;
  startedAt: string | null;
  finishedAt: string | null;
}

const store = globalThis as unknown as { __shelfwiseDetailsJob?: DetailsJob & { stopping: boolean } };
const job = (store.__shelfwiseDetailsJob ??= { running: false, total: 0, done: 0, filled: 0, failed: 0, error: null, startedAt: null, finishedAt: null, stopping: false });

export function detailsJob(): DetailsJob {
  const { running, total, done, filled, failed, error, startedAt, finishedAt } = job;
  return { running, total, done, filled, failed, error, startedAt, finishedAt };
}

/** Steam copies not looked up yet, by item. */
export async function pendingDetails(): Promise<Map<string, number[]>> {
  const prisma = await db();
  const copies = await prisma.copy.findMany({
    where: { externalSource: "steam", detailsFetchedAt: null },
    select: { externalId: true, edition: { select: { workId: true } } },
    orderBy: { createdAt: "asc" },
  });
  const byWork = new Map<string, number[]>();
  for (const c of copies) {
    const appId = Number(c.externalId);
    if (!Number.isInteger(appId) || appId <= 0) continue;
    byWork.set(c.edition.workId, [...(byWork.get(c.edition.workId) ?? []), appId]);
  }
  return byWork;
}

export function stopDetailsJob() {
  if (job.running) {
    job.stopping = true;
    wake?.();
  }
}

/**
 * Start it, or if it's already running let it pick up anything new when it gets there.
 * Games added from the Inbox are queued this way, so adding is instant and the store is
 * only ever asked at one steady pace, however many games arrive at once.
 */
export async function startDetailsJob(): Promise<DetailsJob> {
  if (job.running) return detailsJob();
  const todo = await pendingDetails();
  Object.assign(job, { running: true, stopping: false, total: todo.size, done: 0, filled: 0, failed: 0, error: null, startedAt: new Date().toISOString(), finishedAt: null });
  void run(todo);
  return detailsJob();
}

/** For Inbox routes: queue new Steam games without holding up the response. */
export function queueDetails() {
  startDetailsJob().catch((err) => console.error("Couldn't start the Steam details fill:", err));
}

let wake: (() => void) | null = null;
/** A pause that Stop cuts short. */
const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    const t = setTimeout(done, ms);
    function done() {
      clearTimeout(t);
      wake = null;
      resolve();
    }
    wake = done;
  });

async function run(first: Map<string, number[]>) {
  const prisma = await db();
  const tried = new Set<string>();
  try {
    for (let todo = first; todo.size && !job.stopping; ) {
      for (const [workId, appIds] of todo) {
        if (job.stopping) break;
        tried.add(workId);
        let finished = false; // looked up, or failed for good; not cut short by Stop or Steam being down
        for (let attempt = 1; ; attempt++) {
          try {
            if ((await fillFromSteam(prisma, workId, { appIds })).length) job.filled++;
            finished = true;
            break;
          } catch (err) {
            // Steam busy or briefly unreachable: wait and try again, a few times
            if (err instanceof LookupError && attempt < 4) {
              await wait(attempt * 30_000);
              if (job.stopping) break;
              continue;
            }
            if (err instanceof LookupError) {
              job.error = `${err.message} Stopped; start it again later to carry on.`;
              job.stopping = true;
            } else {
              console.error(`Steam details for item ${workId} failed:`, err);
              job.failed++;
              finished = true;
            }
            break;
          }
        }
        if (finished) job.done++;
        if (job.stopping) break;
      }
      if (job.stopping) break;
      // Anything added while this was running (e.g. more games from the Inbox)
      todo = new Map([...(await pendingDetails())].filter(([id]) => !tried.has(id)));
      job.total += todo.size;
    }
  } finally {
    Object.assign(job, { running: false, stopping: false, finishedAt: new Date().toISOString() });
  }
}
