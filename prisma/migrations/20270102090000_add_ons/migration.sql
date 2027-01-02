-- CreateTable
CREATE TABLE "AddOn" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'dlc',
    "owned" BOOLEAN NOT NULL DEFAULT true,
    "steamAppId" INTEGER,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AddOn_workId_fkey" FOREIGN KEY ("workId") REFERENCES "Work" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "AddOn_workId_idx" ON "AddOn"("workId");

-- CreateIndex
CREATE UNIQUE INDEX "AddOn_workId_steamAppId_key" ON "AddOn"("workId", "steamAppId");

