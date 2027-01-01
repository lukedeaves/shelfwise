import "dotenv/config";
import { defineConfig } from "prisma/config";
import { DB_FILE } from "./src/lib/paths";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // The app's database (SHELFWISE_DATA_DIR/shelfwise.db) unless DATABASE_URL overrides it.
    url: process.env["DATABASE_URL"] ?? `file:${DB_FILE}`,
  },
});
