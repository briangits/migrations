import { describe, expect, it } from 'vitest'
import { FileSystemMigrationLoader } from '../loader'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'

describe('FileSystemMigrationLoader', () => {
    it('loads and parses migration files', async () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'migrations-'))
        fs.writeFileSync(path.join(dir, '001_create_users.sql'), 'CREATE TABLE users;')
        fs.writeFileSync(path.join(dir, '002_add_email.sql'), 'ALTER TABLE users ADD email;')

        const loader = new FileSystemMigrationLoader({ directory: dir })
        const files = await loader.load()

        expect(files).toHaveLength(2)
        expect(files[0]!.sequenceNo).toBe(1)
        expect(files[0]!.name).toBe('create_users')
        expect(files[0]!.sql).toBe('CREATE TABLE users;')
        expect(files[1]!.sequenceNo).toBe(2)
        expect(files[1]!.name).toBe('add_email')

        fs.rmSync(dir, { recursive: true })
    })

    it('ignores non-matching files', async () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'migrations-'))
        fs.writeFileSync(path.join(dir, '001_valid.sql'), 'SELECT 1;')
        fs.writeFileSync(path.join(dir, 'README.md'), '# docs')

        const loader = new FileSystemMigrationLoader({ directory: dir })
        const files = await loader.load()

        expect(files).toHaveLength(1)
        expect(files[0]!.name).toBe('valid')

        fs.rmSync(dir, { recursive: true })
    })

    it('sorts files by sequence number', async () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'migrations-'))
        fs.writeFileSync(path.join(dir, '010_last.sql'), 'SELECT 10;')
        fs.writeFileSync(path.join(dir, '001_first.sql'), 'SELECT 1;')

        const loader = new FileSystemMigrationLoader({ directory: dir })
        const files = await loader.load()

        expect(files[0]!.sequenceNo).toBe(1)
        expect(files[1]!.sequenceNo).toBe(10)

        fs.rmSync(dir, { recursive: true })
    })
})
