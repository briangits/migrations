import { MigrationFile, MigrationLoader } from './loader'
import { Migration } from './Migration'
import { MigrationExecutor } from './MigrationExecutor'
import { MigrationStatus } from './MigrationStatus'
import { MigrationTracker } from './MigrationTracker'
import { ModifiedMigration } from './ModifiedMigration'

export class MigrationManager {
    constructor(
        protected readonly loader: MigrationLoader,
        protected readonly tracker: MigrationTracker,
        protected readonly executor: MigrationExecutor
    ) {}

    async setup(): Promise<void> {
        await this.tracker.setup()
    }

    async getUnregisteredMigrations(): Promise<MigrationFile[]> {
        const savedMigrations = await this.tracker.getAll()
        const migrationFiles = await this.loader.load()

        return migrationFiles.filter(it => {
            return !savedMigrations.some(saved => saved.sequenceNo === it.sequenceNo)
        })
    }

    async getModifiedMigrations(...statuses: MigrationStatus[]): Promise<ModifiedMigration[]> {
        const migrations = await Promise.all(
            statuses.map(status => this.tracker.getByStatus(status))
        ).then(it => it.flat())
        const migrationFiles = await this.loader.load()

        return migrations
            .map(it => {
                const file = migrationFiles.find(file => file.sequenceNo === it.sequenceNo)
                if (!file || file.sql === it.sql) return null

                return {
                    ...it,
                    newSQL: file.sql
                }
            })
            .filter(it => it !== null) as ModifiedMigration[]
    }

    async loadMigrations(): Promise<{
        newMigrations: Migration[]
        modifiedMigrations: ModifiedMigration[]
    }> {
        const newMigrationFiles = await this.getUnregisteredMigrations()
        const modifiedMigrations = await this.getModifiedMigrations(
            MigrationStatus.PENDING,
            MigrationStatus.FAILED
        )

        const newMigrations = await Promise.all(
            newMigrationFiles.map(async file => {
                const migration: Migration = {
                    sequenceNo: file.sequenceNo,
                    name: file.name,
                    description: null,
                    sql: file.sql,
                    validated: false,
                    status: MigrationStatus.PENDING,
                    appliedAt: null
                }

                await this.tracker.save(migration)

                return migration
            })
        )

        return {
            newMigrations,
            modifiedMigrations
        }
    }

    async simulate(): Promise<void> {
        const migrations = await this.tracker.getByStatus(MigrationStatus.PENDING)
        if (migrations.length === 0) return

        for (const migration of migrations) {
            await this.executor.simulate(migration)
        }
    }

    async execute(): Promise<void> {
        const migrations = await this.tracker.getByStatus(MigrationStatus.PENDING)
        if (migrations.length === 0) return

        for (const migration of migrations) {
            await this.executor.execute(migration)
        }
    }
}
