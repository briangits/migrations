import { MigrationFile } from './MigrationFile'

export interface MigrationLoader {
    load(): Promise<MigrationFile[]>
}
