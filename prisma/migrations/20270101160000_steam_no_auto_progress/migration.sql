-- Steam games no longer get a progress automatically (Playing if ever played, otherwise
-- Backlog). Clear the ones Steam set, leaving anything you've set or logged yourself:
-- only works with a Steam copy, no activity, and no edits since the progress was set,
-- either when the work was created from Steam or when Steam was matched to it.
UPDATE "Work" SET "status" = NULL
WHERE "status" IN ('playing', 'backlog')
  AND NOT EXISTS (SELECT 1 FROM "Activity" a WHERE a."workId" = "Work"."id")
  AND EXISTS (
    SELECT 1 FROM "Edition" e JOIN "Copy" c ON c."editionId" = e."id"
    WHERE e."workId" = "Work"."id" AND c."externalSource" = 'steam'
      AND (
        -- created from Steam (its copy made within seconds) and never edited
        (abs(julianday(c."createdAt") - julianday("Work"."createdAt")) * 86400 < 10
          AND abs(julianday("Work"."updatedAt") - julianday("Work"."createdAt")) * 86400 < 10)
        -- or set to Playing when Steam was matched to it, and not edited since
        OR ("Work"."status" = 'playing' AND abs(julianday("Work"."updatedAt") - julianday(c."createdAt")) * 86400 < 5)
      )
  );
