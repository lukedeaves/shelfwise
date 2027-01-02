-- Whether a category shows in the library's Everything view
ALTER TABLE "Category" ADD COLUMN "inEverything" BOOLEAN NOT NULL DEFAULT true;
