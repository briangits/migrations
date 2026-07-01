import { describe, expect, it, vi } from 'vitest'
import { MigrationStatus } from '../MigrationStatus'
import { PostgresMigrationExecutor, PostgresMigrationTracker } from '../postgres'

describe('PostgresMigrationTracker', () => {
    it('setup creates table', async () => {
        const queries: { text: string; values?: unknown[] | undefined }[] = []
        const mockClient = {
            query: vi.fn(async (text: string, values?: unknown[]) => {
                queries.push({ text, values })
            })
        }

        const tracker = new PostgresMigrationTracker(mockClient as any, 'migrations')
        await tracker.setup()

        expect(queries).toHaveLength(1)
        expect(queries[0]!.text).toContain('CREATE TABLE IF NOT EXISTS')
    })

    it('getAll returns mapped migrations', async () => {
        const mockClient = {
            query: vi.fn(async () => ({
                rows: [
                    {
                        sequence_no: 1,
                        name: 'm1',
                        description: null,
                        sql: 'SELECT 1;',
                        validated: false,
                        status: 'PENDING',
                        applied_at: null
                    }
                ]
            }))
        }

        const tracker = new PostgresMigrationTracker(mockClient as any, 'migrations')
        const result = await tracker.getAll()

        expect(result).toHaveLength(1)
        expect(result[0]!.sequenceNo).toBe(1)
        expect(result[0]!.status).toBe(MigrationStatus.PENDING)
    })

    it('save inserts migration', async () => {
        const queries: { text: string; values?: unknown[] | undefined }[] = []
        const mockClient = {
            query: vi.fn(async (text: string, values?: unknown[]) => {
                queries.push({ text, values })
            })
        }

        const tracker = new PostgresMigrationTracker(mockClient as any, 'migrations')
        await tracker.save({
            sequenceNo: 1,
            name: 'm1',
            sql: 'SELECT 1;',
            validated: false,
            status: MigrationStatus.PENDING,
            appliedAt: null,
            description: null
        })

        expect(queries).toHaveLength(1)
        expect(queries[0]!.text).toContain('INSERT INTO')
        expect(queries[0]!.values).toContain(MigrationStatus.PENDING)
    })
})

describe('PostgresMigrationExecutor', () => {
    it('simulate runs in transaction then rolls back', async () => {
        const queries: string[] = []
        const mockClient = {
            query: vi.fn(async (text: string, values?: unknown[]) => {
                queries.push(text)
            })
        }

        const executor = new PostgresMigrationExecutor(mockClient as any, 'migrations')
        await executor.simulate({
            sequenceNo: 1,
            name: 'm1',
            sql: 'CREATE TABLE t;',
            validated: false,
            status: MigrationStatus.PENDING,
            appliedAt: null,
            description: null
        })

        expect(queries).toHaveLength(3)
        expect(queries[0]).toBe('BEGIN')
        expect(queries[1]).toBe('CREATE TABLE t;')
        expect(queries[2]).toBe('ROLLBACK')
    })

    it('execute runs in transaction and updates status', async () => {
        const queries: string[] = []
        const mockClient = {
            query: vi.fn(async (text: string, values?: unknown[]) => {
                queries.push(text)
            })
        }

        const executor = new PostgresMigrationExecutor(mockClient as any, 'migrations')
        await executor.execute({
            sequenceNo: 1,
            name: 'm1',
            sql: 'CREATE TABLE t;',
            validated: false,
            status: MigrationStatus.PENDING,
            appliedAt: null,
            description: null
        })

        expect(queries).toHaveLength(4)
        expect(queries[0]).toBe('BEGIN')
        expect(queries[1]).toBe('CREATE TABLE t;')
        expect(queries[2]).toContain('UPDATE')
        expect(queries[3]).toBe('COMMIT')
    })
})
