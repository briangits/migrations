import { Migration } from './Migration'
import { MigrationStatus } from './MigrationStatus'

export interface MigrationTracker {
    setup(): Promise<void>

    getAll(): Promise<Migration[]>
    getByStatus(status: MigrationStatus): Promise<Migration[]>

    save(migration: Migration): Promise<void>
}
