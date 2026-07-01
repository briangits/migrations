import { Migration } from './Migration'

export interface MigrationExecutor {
    simulate(migration: Migration): Promise<void>
    execute(migration: Migration): Promise<void>
}
