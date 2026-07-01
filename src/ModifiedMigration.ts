import { Migration } from './Migration'

export interface ModifiedMigration extends Migration {
    newSQL: string
}
