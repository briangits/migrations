import { MigrationStatus } from './MigrationStatus'

export interface Migration {
    sequenceNo: number
    name: string
    description: string | null
    sql: string
    validated: boolean
    status: MigrationStatus
    appliedAt: Date | null
}
