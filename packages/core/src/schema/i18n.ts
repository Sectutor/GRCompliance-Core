import { pgTable, serial, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/pg-core";

/**
 * One row per translated field of a system catalog entity.
 * The English column on the source table stays the source.
 * `entity_key` is a stable business id, not the serial primary key.
 */
export const catalogTranslations = pgTable("catalog_translations", {
  id: serial("id").primaryKey(),
  entityType: varchar("entity_type", { length: 64 }).notNull(),
  entityKey: varchar("entity_key", { length: 255 }).notNull(),
  field: varchar("field", { length: 64 }).notNull(),
  locale: varchar("locale", { length: 16 }).notNull(),
  text: text("text").notNull(),
  status: varchar("status", { length: 32 }).notNull().default("draft"),
  origin: varchar("origin", { length: 16 }).notNull().default("machine"),
  sourceHash: varchar("source_hash", { length: 64 }),
  reviewedBy: varchar("reviewed_by", { length: 255 }),
  reviewedAt: timestamp("reviewed_at"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => ({
  entityFieldLocale: uniqueIndex("catalog_translations_entity_field_locale").on(
    table.entityType,
    table.entityKey,
    table.field,
    table.locale,
  ),
}));
