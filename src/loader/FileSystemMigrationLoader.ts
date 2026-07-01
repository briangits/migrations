import { readdir, readFile } from 'node:fs/promises'
import { basename, extname, join } from 'node:path'
import { MigrationFile } from './MigrationFile'
import { MigrationLoader } from './MigrationLoader'

export interface FileSystemMigrationLoaderConfig {
    directory: string
    pattern?: RegExp
    extensions?: string[]
}

export class FileSystemMigrationLoader implements MigrationLoader {
    private static readonly DEFAULT_PATTERN = /^\d+_.+\.(sql|js|ts)$/ // e.g., 001_create_users.sql
    private static readonly DEFAULT_EXTENSIONS = ['.sql']

    constructor(private readonly config: FileSystemMigrationLoaderConfig) {}

    async load(): Promise<MigrationFile[]> {
        const files = await readdir(this.config.directory)
        const matchedFiles = files.filter(file => this.isValidFile(file))

        const migrationFiles = await Promise.all(
            matchedFiles.map(async file => {
                const filePath = join(this.config.directory, file)
                const content = await readFile(filePath, 'utf-8')
                return this.parse(file, content, filePath)
            })
        )

        return migrationFiles.sort((a, b) => a.sequenceNo - b.sequenceNo)
    }

    private isValidFile(filename: string): boolean {
        const pattern = this.config.pattern ?? FileSystemMigrationLoader.DEFAULT_PATTERN
        if (!pattern.test(filename)) return false

        const extensions = this.config.extensions ?? FileSystemMigrationLoader.DEFAULT_EXTENSIONS
        return extensions.includes(extname(filename))
    }

    private parse(filename: string, content: string, path: string): MigrationFile {
        const match = /^\d+/.exec(filename)
        if (!match) {
            throw new Error(`Invalid migration filename: ${filename}. Must start with a number.`)
        }

        const sequenceNo = parseInt(match[0], 10)
        const name = basename(filename, extname(filename)).replace(/^\d+_/, '')

        return {
            path,
            sequenceNo,
            name,
            sql: content
        }
    }
}
