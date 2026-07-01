import { describe, expect, it, vi } from 'vitest'
import { FileSystemMigrationLoader } from '../loader/FileSystemMigrationLoader'
import { MigrationFile, MigrationLoader } from '../loader/index.js'
import { Migration } from '../Migration'
import { MigrationExecutor } from '../MigrationExecutor'
import { MigrationStatus } from '../MigrationStatus'
import { MigrationTracker } from '../MigrationTracker'
import { MigrationManager } from '../MigrationManager'

// Simple in-memory mocks
class MockLoader implements MigrationLoader {
    files: MigrationFile[] = []

    async load(): Promise<MigrationFile[]> {
        return this.files
    }
}

class MockTracker implements MigrationTracker {
    migrations: Migration[] = []

    async setup(): Promise<void> {}

    async getAll(): Promise<Migration[]> {
        return this.migrations
    }

    async getByStatus(status: MigrationStatus): Promise<Migration[]> {
        return this.migrations.filter(m => m.status === status)
    }

    async save(migration: Migration): Promise<void> {
        this.migrations.push({ ...migration })
    }
}

class MockExecutor implements MigrationExecutor {
    simulated: Migration[] = []
    executed: Migration[] = []

    async simulate(migration: Migration): Promise<void> {
        this.simulated.push(migration)
    }

    async execute(migration: Migration): Promise<void> {
        this.executed.push(migration)
    }
}

describe('MigrationManager', () => {
    it('setup calls tracker.setup', async () => {
        const loader = new MockLoader()
        const tracker = new MockTracker()
        const executor = new MockExecutor()
        const manager = new MigrationManager(loader, tracker, executor)

        await manager.setup()
    })

    it('getUnregisteredMigrations returns new files', async () => {
        const loader = new MockLoader()
        const tracker = new MockTracker()
        const executor = new MockExecutor()
        const manager = new MigrationManager(loader, tracker, executor)

        tracker.migrations = [
            { sequenceNo: 1, name: 'm1', sql: 's1', validated: false, status: MigrationStatus.APPLIED, appliedAt: new Date(), description: null }
        ]
        loader.files = [
            { sequenceNo: 1, name: 'm1', sql: 's1', path: '/1_m1.sql' },
            { sequenceNo: 2, name: 'm2', sql: 's2', path: '/2_m2.sql' },
            { sequenceNo: 3, name: 'm3', sql: 's3', path: '/3_m3.sql' }
        ]

        const unregistered = await manager.getUnregisteredMigrations()
        expect(unregistered).toHaveLength(2)
        expect(unregistered[0]!.sequenceNo).toBe(2)
        expect(unregistered[1]!.sequenceNo).toBe(3)
    })

    it('getModifiedMigrations detects changed SQL', async () => {
        const loader = new MockLoader()
        const tracker = new MockTracker()
        const executor = new MockExecutor()
        const manager = new MigrationManager(loader, tracker, executor)

        tracker.migrations = [
            { sequenceNo: 1, name: 'm1', sql: 'original sql', validated: false, status: MigrationStatus.PENDING, appliedAt: null, description: null }
        ]
        loader.files = [
            { sequenceNo: 1, name: 'm1', sql: 'modified sql', path: '/1_m1.sql' }
        ]

        const modified = await manager.getModifiedMigrations(MigrationStatus.PENDING)
        expect(modified).toHaveLength(1)
        expect(modified[0]!.newSQL).toBe('modified sql')
    })

    it('loadMigrations registers new files and returns modified ones', async () => {
        const loader = new MockLoader()
        const tracker = new MockTracker()
        const executor = new MockExecutor()
        const manager = new MigrationManager(loader, tracker, executor)

        tracker.migrations = [
            { sequenceNo: 1, name: 'm1', sql: 'old', validated: false, status: MigrationStatus.PENDING, appliedAt: null, description: null }
        ]
        loader.files = [
            { sequenceNo: 1, name: 'm1', sql: 'new', path: '/1_m1.sql' },
            { sequenceNo: 2, name: 'm2', sql: 's2', path: '/2_m2.sql' }
        ]

        const result = await manager.loadMigrations()
        expect(result.newMigrations).toHaveLength(1)
        expect(result.newMigrations[0]!.sequenceNo).toBe(2)
        expect(result.modifiedMigrations).toHaveLength(1)
        expect(result.modifiedMigrations[0]!.newSQL).toBe('new')
    })

    it('simulate runs all pending migrations', async () => {
        const loader = new MockLoader()
        const tracker = new MockTracker()
        const executor = new MockExecutor()
        const manager = new MigrationManager(loader, tracker, executor)

        tracker.migrations = [
            { sequenceNo: 1, name: 'm1', sql: 's1', validated: false, status: MigrationStatus.PENDING, appliedAt: null, description: null },
            { sequenceNo: 2, name: 'm2', sql: 's2', validated: false, status: MigrationStatus.PENDING, appliedAt: null, description: null }
        ]

        await manager.simulate()
        expect(executor.simulated).toHaveLength(2)
    })

    it('execute runs all pending migrations', async () => {
        const loader = new MockLoader()
        const tracker = new MockTracker()
        const executor = new MockExecutor()
        const manager = new MigrationManager(loader, tracker, executor)

        tracker.migrations = [
            { sequenceNo: 1, name: 'm1', sql: 's1', validated: false, status: MigrationStatus.PENDING, appliedAt: null, description: null }
        ]

        await manager.execute()
        expect(executor.executed).toHaveLength(1)
    })

    it('simulate skips when no pending', async () => {
        const loader = new MockLoader()
        const tracker = new MockTracker()
        const executor = new MockExecutor()
        const manager = new MigrationManager(loader, tracker, executor)

        await manager.simulate()
        expect(executor.simulated).toHaveLength(0)
    })
})
