import { Migration } from '../Migration'
import { MigrationStatus } from '../MigrationStatus'
import { MigrationTracker } from '../MigrationTracker'

/**
 * Minimal interface representing a pg client or pool that can execute queries.
 * Compatible with the `pg` package's `Pool`, `PoolClient`, and `Client`.
 */
export interface PostgresQueryable {
    query<R extends Record<string, unknown> = Record<string, unknown>>(
        text: string,
        values?: unknown[]
    ): Promise<{ rows: R[] }>
    query(sql: string): Promise<void>
}

export class PostgresMigrationTracker implements MigrationTracker {
    constructor(
        private readonly client: PostgresQueryable,
        private readonly tableName: string
    ) {}

    async setup(): Promise<void> {
        const query = `
            CREATE TABLE IF NOT EXISTS "${this.tableName}" (
                sequence_no INT PRIMARY KEY,
                name TEXT NOT NULL,
                description TEXT,
                sql TEXT NOT NULL,
                validated BOOLEAN NOT NULL DEFAULT FALSE,
                status TEXT NOT NULL,
                applied_at TIMESTAMPTZ
            )
        `
        await this.client.query(query)
    }

    async getAll(): Promise<Migration[]> {
        const query = `SELECT * FROM "${this.tableName}" ORDER BY sequence_no`
        const result = await this.client.query<MigrationRow>(query)
        return result.rows.map(row => this.toMigration(row))
    }

    async getByStatus(status: MigrationStatus): Promise<Migration[]> {
        const query = `SELECT * FROM "${this.tableName}" WHERE status = $1 ORDER BY sequence_no`
        const result = await this.client.query<MigrationRow>(query, [status])
        return result.rows.map(row => this.toMigration(row))
    }

    async save(migration: Migration): Promise<void> {
        const query = `
            INSERT INTO "${this.tableName}" (
                sequence_no, name, description, sql, validated, status, applied_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7)
            ON CONFLICT (sequence_no) DO UPDATE SET
                name = EXCLUDED.name,
                description = EXCLUDED.description,
                sql = EXCLUDED.sql,
                validated = EXCLUDED.validated,
                status = EXCLUDED.status,
                applied_at = EXCLUDED.applied_at
        `
        await this.client.query(query, [
            migration.sequenceNo,
            migration.name,
            migration.description,
            migration.sql,
            migration.validated,
            migration.status,
            migration.appliedAt
        ])
    }

    /** Updates the status and appliedAt of a migration in the tracking table. */
    async updateStatus(
        sequenceNo: number,
        status: MigrationStatus,
        appliedAt: Date | null
    ): Promise<void> {
        const query = `UPDATE "${this.tableName}" SET status = $1, applied_at = $2 WHERE sequence_no = $3`
        await this.client.query(query, [status, appliedAt, sequenceNo])
    }

    private toMigration(row: MigrationRow): Migration {
        return {
            sequenceNo: row.sequence_no,
            name: row.name,
            description: row.description ?? null,
            sql: row.sql,
            validated: row.validated,
            status: row.status as MigrationStatus,
            appliedAt: row.applied_at ? new Date(row.applied_at) : null
        }
    }
}

// ---------------------------------------------------------------------------
// Internal types
// ---------------------------------------------------------------------------

interface MigrationRow extends Record<string, unknown> {
    sequence_no: number
    name: string
    description: string | null
    sql: string
    validated: boolean
    status: string
    applied_at: Date | null
}
