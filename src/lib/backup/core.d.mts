export const FORMAT: string;
export function snapshotDatabase(dbFile: string, destPath: string): Promise<void>;
export function buildJsonFiles(dbFile: string): Promise<{ itemCount: number; files: { path: string; content: Buffer }[] }>;
export function listPhotos(dataDir: string): { path: string; source: string }[];
