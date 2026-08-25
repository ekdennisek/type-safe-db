import { AsyncLocalStorage } from "async_hooks";
import pg from "pg";
import { SQLStatement } from "sql-template-strings";

type SqlLike = SQLStatement | string;

const textTypeParsers = new Map<number, (value: string) => unknown>([
    [pg.types.builtins.DATE, (value) => value],
    [pg.types.builtins.INT8, (value) => parseInt(value, 10)],
    [pg.types.builtins.NUMERIC, (value) => parseFloat(value)],
]);

const defaultTypes: pg.CustomTypesConfig = {
    getTypeParser: ((oid: number, format?: "text" | "binary") => {
        if (format !== "binary") {
            const parser = textTypeParsers.get(oid);
            if (parser) return parser;
        }
        return pg.types.getTypeParser(oid as never, format as never);
    }) as pg.CustomTypesConfig["getTypeParser"],
};

export class DbPool {
    private readonly asyncLocalStorage: AsyncLocalStorage<pg.PoolClient>;
    private readonly pool: pg.Pool;

    public constructor(
        config?: pg.PoolConfig,
        onError?: (error: Error) => void,
    ) {
        this.asyncLocalStorage = new AsyncLocalStorage();
        this.pool = new pg.Pool({ types: defaultTypes, ...config });
        this.pool.on(
            "error",
            onError ??
                ((error) => console.error("pg idle client error", error)),
        );
    }

    public async executeQuery<T extends pg.QueryResultRow>(
        statement: SqlLike,
    ): Promise<pg.QueryResult<T>> {
        let client = this.asyncLocalStorage.getStore();
        const shouldReleaseClient = client === undefined;
        if (!client) {
            client = await this.pool.connect();
        }

        try {
            return await client.query<T>(statement);
        } finally {
            if (shouldReleaseClient) {
                client.release();
            }
        }
    }

    public async transaction<T>(callback: () => Promise<T>): Promise<T> {
        const client = await this.pool.connect();
        try {
            await client.query("BEGIN");
            return await this.asyncLocalStorage.run(client, async () => {
                const result = await callback();
                await client.query("COMMIT");
                return result;
            });
        } catch (error) {
            try {
                await client.query("ROLLBACK");
            } catch {
                // Rethrow the original error, not a ROLLBACK failure.
            }
            throw error;
        } finally {
            client.release();
        }
    }
}
