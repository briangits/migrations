import { Migration } from '../Migration'
import { MigrationStatus } from '../MigrationStatus'
import { MigrationExecutor } from '../MigrationExecutor'
import { PostgresQueryable } from './PostgresMigrationTracker'

export class PostgresMigrationExecutor implements MigrationExecutor {
    constructor(
        private readonly client: PostgresQueryable,
        private readonly tableName: string
    ) {}

    async simulate(migration: Migration): Promise<void> {
        await this.client.query('BEGIN')
        try {
            await this.client.query(migration.sql)
            await this.client.query('ROLLBACK')
        } catch (error) {
            try {
                await this.client.query('ROLLBACK')
            } catch {
                // Ignore rollback errors
            }
            throw error
        }
    }

    async execute(migration: Migration): Promise<void> {
        await this.client.query('BEGIN')
        try {
            await this.client.query(migration.sql)
            const updateQuery = `UPDATE "${this.tableName}" SET status = $1, applied_at = $2 WHERE sequence_no = $3`
            await this.client.query(updateQuery, [
                MigrationStatus.APPLIED,
                new Date(),
                migration.sequenceNo
            ])
            await this.client.query('COMMIT')
        } catch (error) {
            try {
                await this.client.query('ROLLBACK')
            } catch {
                // Ignore rollback errors
            }
            throw error
        }
    }
}
