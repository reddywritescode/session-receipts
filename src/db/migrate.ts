import { schemaSql } from "./schema.ts";

export function plannedMigrations() {
  return [{ id: "0001_initial", sql: schemaSql }];
}
