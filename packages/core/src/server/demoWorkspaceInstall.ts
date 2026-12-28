/**
 * Fictional demo workspace (the seeded LaTorre template).
 *
 * Removal looks at the marker written by the seed: deployment_type
 * demo_template and notes beginning with grc-demo-template:. The display
 * name is not a key. A workspace that only shares the name is left in place,
 * including its rows and its members.
 */

export const DEMO_TEMPLATE_CLIENT_ID = 7;
export const DEMO_TEMPLATE_DEPLOYMENT_TYPE = "demo_template";
export const DEMO_TEMPLATE_NOTE_PREFIX = "grc-demo-template:";
export const DEMO_TEMPLATE_NOTE = "grc-demo-template:v1";
export const DEMO_WORKSPACE_CONFIRMATION = "remove demo workspace";

const NEVER_DELETE = new Set([
    "users",
    "clients",
    "accounts",
    "sessions",
    "magic_links",
    "schema_migrations",
]);

export type DemoTemplateRow = {
    deploymentType?: string | null;
    deployment_type?: string | null;
    notes?: string | null;
    name?: string | null;
};

export function isDemoTemplateRow(row: DemoTemplateRow | null | undefined): boolean {
    if (!row) return false;
    const deployment = row.deploymentType ?? row.deployment_type;
    return deployment === DEMO_TEMPLATE_DEPLOYMENT_TYPE
        && typeof row.notes === "string"
        && row.notes.startsWith(DEMO_TEMPLATE_NOTE_PREFIX);
}

export type DemoWorkspaceLoadPlan =
    | { status: "seed" }
    | { status: "already" }
    | { status: "blocked" };

/** Decide an in-app load. The name is ignored. A real row in the template slot blocks the seed. */
export function planDemoWorkspaceLoad(row: DemoTemplateRow | null | undefined): DemoWorkspaceLoadPlan {
    if (!row) return { status: "seed" };
    if (isDemoTemplateRow(row)) return { status: "already" };
    return { status: "blocked" };
}

export async function loadDemoWorkspace(
    row: DemoTemplateRow | null | undefined,
    seed: () => Promise<void>,
): Promise<{ status: "seeded" | "already" | "blocked" }> {
    const plan = planDemoWorkspaceLoad(row);
    if (plan.status !== "seed") return plan;
    await seed();
    return { status: "seeded" };
}

export type SqlRunner = {
    many(query: string): Promise<readonly Record<string, unknown>[]> | readonly Record<string, unknown>[];
    none(query: string): Promise<void> | void;
};

function assertTable(name: string): string {
    if (!/^[a-z_][a-z0-9_]*$/.test(name) || NEVER_DELETE.has(name)) {
        throw new Error("Refusing to delete from an unexpected table");
    }
    return name;
}

function assertClientId(id: number): number {
    if (!Number.isInteger(id) || id <= 0) throw new Error("Demo workspace id is not a positive integer");
    return id;
}

/**
 * Delete every workspace that carries the demo marker, and the rows that
 * point at it through client_id. Users are not deleted. A second workspace
 * is not deleted, even when its name matches the fictional one.
 */
export async function removeMarkedDemoWorkspaces(db: SqlRunner): Promise<{ removedIds: number[] }> {
    await db.none("BEGIN");
    try {
        const candidates = await db.many(
            "SELECT id, deployment_type, notes FROM clients " +
            "WHERE deployment_type = 'demo_template' " +
            "AND notes LIKE 'grc-demo-template:%'",
        );
        const removedIds: number[] = [];
        for (const candidate of candidates) {
            if (!isDemoTemplateRow(candidate)) continue;
            const id = assertClientId(Number(candidate.id));
            const confirmed = await db.many(
                "SELECT id, deployment_type, notes FROM clients " +
                `WHERE id = ${id} AND deployment_type = 'demo_template' AND notes LIKE 'grc-demo-template:%'`,
            );
            if (confirmed.length !== 1 || !isDemoTemplateRow(confirmed[0])) continue;

            const tables = await db.many(
                "SELECT table_name FROM information_schema.columns " +
                "WHERE table_schema = 'public' AND column_name = 'client_id'",
            );
            let pending = [...new Set(tables.map((row) => String(row.table_name ?? row.TABLE_NAME ?? "")))].filter(
                (name) => /^[a-z_][a-z0-9_]*$/.test(name) && !NEVER_DELETE.has(name),
            );
            for (let pass = 0; pass < 8 && pending.length > 0; pass += 1) {
                const again: string[] = [];
                for (const table of pending) {
                    try {
                        await db.none(`DELETE FROM ${assertTable(table)} WHERE client_id = ${id}`);
                    } catch (err: any) {
                        const message = String(err?.message || err);
                        if (/foreign key|violates|still referenced/i.test(message)) {
                            again.push(table);
                            continue;
                        }
                        throw err;
                    }
                }
                if (again.length === pending.length) {
                    throw new Error("Demo workspace rows are still referenced");
                }
                pending = again;
            }

            const deleted = await db.many(
                "DELETE FROM clients " +
                `WHERE id = ${id} AND deployment_type = 'demo_template' AND notes LIKE 'grc-demo-template:%' ` +
                "RETURNING id",
            );
            if (deleted.length === 1) removedIds.push(id);
        }
        await db.none("COMMIT");
        return { removedIds };
    } catch (err) {
        try {
            await db.none("ROLLBACK");
        } catch {
            // The original error is the one the caller needs.
        }
        throw err;
    }
}
