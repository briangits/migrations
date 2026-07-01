#!/usr/bin/env node

import { Command } from 'commander'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { Client } from 'pg'
import { FileSystemMigrationLoader } from '../loader'
import { MigrationManager } from '../MigrationManager.js'
import { MigrationStatus } from '../MigrationStatus.js'
import { PostgresMigrationExecutor } from '../postgres'
import { PostgresMigrationTracker } from '../postgres'

interface ConfigFile {
    migrationsDirectory: string
    postgres: {
        host: string
        port: number
        database: string
        user: string
        password: string
    }
    tableName: string
}

function readConfig(configPath: string): ConfigFile {
    const resolvedPath = path.resolve(configPath)
    if (!fs.existsSync(resolvedPath)) {
        throw new Error(`Config file not found: ${configPath}`)
    }
    const content = fs.readFileSync(resolvedPath, 'utf-8')
    return JSON.parse(content) as ConfigFile
}

async function pgFromConfig(configPath: string) {
    const config = readConfig(configPath)
    const client = new Client({
        host: config.postgres.host,
        port: config.postgres.port,
        database: config.postgres.database,
        user: config.postgres.user,
        password: config.postgres.password
    })
    await client.connect()
    return { client, config }
}

async function setup(configPath: string) {
    try {
        const { client, config } = await pgFromConfig(configPath)
        const tracker = new PostgresMigrationTracker(client, config.tableName)
        await tracker.setup()
        console.log('Migration tracking table initialized successfully.')
        await client.end()
    } catch (error) {
        console.error('Setup failed:', error)
        process.exit(1)
    }
}

async function loadMigrations(configPath: string) {
    try {
        const config = readConfig(configPath)
        const { client } = await pgFromConfig(configPath)
        const loader = new FileSystemMigrationLoader({
            directory: config.migrationsDirectory
        })
        const tracker = new PostgresMigrationTracker(client, config.tableName)
        const executor = new PostgresMigrationExecutor(client, config.tableName)
        const manager = new MigrationManager(loader, tracker, executor)

        const { newMigrations, modifiedMigrations } = await manager.loadMigrations()

        if (newMigrations.length === 0 && modifiedMigrations.length === 0) {
            console.log('No new or modified migrations found.')
            return
        }

        if (newMigrations.length > 0) {
            console.log(`Found and registered ${newMigrations.length} new migration(s):`)
            for (const migration of newMigrations) {
                console.log(`  [${migration.sequenceNo}] ${migration.name}`)
            }
        }

        if (modifiedMigrations.length > 0) {
            console.log(`Found ${modifiedMigrations.length} modified migration(s):`)
            for (const migration of modifiedMigrations) {
                console.log(`  [${migration.sequenceNo}] ${migration.name}`)
            }
        }
    } catch (error) {
        console.error('Load failed:', error)
        process.exit(1)
    }
}

async function showStatus(configPath: string) {
    try {
        const { client, config } = await pgFromConfig(configPath)
        const tracker = new PostgresMigrationTracker(client, config.tableName)
        const allMigrations = await tracker.getAll()

        if (allMigrations.length === 0) {
            console.log('No migrations registered in the tracking table.')
            await client.end()
            return
        }

        const pending = allMigrations.filter(m => m.status === MigrationStatus.PENDING)
        const failed = allMigrations.filter(m => m.status === MigrationStatus.FAILED)
        const applied = allMigrations.filter(m => m.status === MigrationStatus.APPLIED)

        console.log('\nMigration Status:\n')
        console.log(`  Pending:   ${pending.length}`)
        console.log(`  Failed:    ${failed.length}`)
        console.log(`  Applied:   ${applied.length}`)
        console.log(`  Total:     ${allMigrations.length}\n`)

        if (pending.length > 0) {
            console.log('Pending migrations:')
            for (const migration of pending) {
                console.log(`  [${migration.sequenceNo}] ${migration.name}`)
            }
            console.log('')
        }

        if (failed.length > 0) {
            console.log('Failed migrations:')
            for (const migration of failed) {
                console.log(`  [${migration.sequenceNo}] ${migration.name}`)
            }
            console.log('')
        }

        await client.end()
    } catch (error) {
        console.error('Status failed:', error)
        process.exit(1)
    }
}

async function simulate(configPath: string) {
    try {
        const config = readConfig(configPath)
        const { client } = await pgFromConfig(configPath)
        const loader = new FileSystemMigrationLoader({
            directory: config.migrationsDirectory
        })
        const tracker = new PostgresMigrationTracker(client, config.tableName)
        const executor = new PostgresMigrationExecutor(client, config.tableName)
        const manager = new MigrationManager(loader, tracker, executor)

        console.log('Simulating pending migrations (dry run)...')
        await manager.simulate()
        console.log(
            'Simulation completed successfully - all pending migrations would apply correctly.'
        )
    } catch (error) {
        console.error('Simulation failed:', error)
        process.exit(1)
    }
}

async function execute(configPath: string) {
    try {
        const config = readConfig(configPath)
        const { client } = await pgFromConfig(configPath)
        const loader = new FileSystemMigrationLoader({
            directory: config.migrationsDirectory
        })
        const tracker = new PostgresMigrationTracker(client, config.tableName)
        const executor = new PostgresMigrationExecutor(client, config.tableName)
        const manager = new MigrationManager(loader, tracker, executor)

        console.log('Executing pending migrations...')
        await manager.execute()
        console.log('Migrations executed successfully.')
    } catch (error) {
        console.error('Execution failed:', error)
        process.exit(1)
    }
}

const program = new Command()

program.name('migrations').description('Database migrations manager CLI').version('0.0.1')

program.option('-c, --config <path>', 'path to config file', 'migrations.config.json')

program
    .command('setup')
    .description('Initialize the migration tracking table')
    .action(async () => {
        const opts = program.opts<Record<string, string | undefined>>()
        await setup(opts.config ?? 'migrations.config.json')
    })

program
    .command('load')
    .description('Discover and register new migrations')
    .action(async () => {
        const opts = program.opts<Record<string, string | undefined>>()
        await loadMigrations(opts.config ?? 'migrations.config.json')
    })

program
    .command('status')
    .alias('info')
    .description('Show migration status')
    .action(async () => {
        const opts = program.opts<Record<string, string | undefined>>()
        await showStatus(opts.config ?? 'migrations.config.json')
    })

program
    .command('simulate')
    .description('Run a dry-run of pending migrations')
    .action(async () => {
        const opts = program.opts<Record<string, string | undefined>>()
        await simulate(opts.config ?? 'migrations.config.json')
    })

program
    .command('execute')
    .description('Run pending migrations')
    .action(async () => {
        const opts = program.opts<Record<string, string | undefined>>()
        await execute(opts.config ?? 'migrations.config.json')
    })

program.parseAsync(process.argv)
