import pg from "pg";
import { SQLStatement } from "sql-template-strings";
import { z } from "zod";
import { DbPool } from "../dbPool.js";

type SqlLike = SQLStatement | string;

export interface Queries {
    none(statement: SqlLike): Promise<number | null>;
    one<T extends pg.QueryResultRow>(
        statement: SqlLike,
        schema: z.ZodType<T>,
    ): Promise<T>;
    oneOrNone<T extends pg.QueryResultRow>(
        statement: SqlLike,
        schema: z.ZodType<T>,
    ): Promise<T | undefined>;
    many<T extends pg.QueryResultRow>(
        statement: SqlLike,
        schema: z.ZodType<T>,
    ): Promise<T[]>;
    tx<T>(callback: () => Promise<T>): Promise<T>;
}

export function createQueries(dbPool: DbPool): Queries {
    async function query<T extends pg.QueryResultRow>(
        statement: SqlLike,
        schema?: z.ZodType<T>,
    ): Promise<T[]> {
        const { rows } = await dbPool.executeQuery<T>(statement);
        if (!schema) return rows;

        return z.array(schema).parse(rows);
    }

    async function none(statement: SqlLike): Promise<number | null> {
        const { rowCount } = await dbPool.executeQuery(statement);
        return rowCount;
    }

    async function one<T extends pg.QueryResultRow>(
        statement: SqlLike,
        schema: z.ZodType<T>,
    ): Promise<T> {
        const rows = await query<T>(statement, schema);
        const row = rows[0];
        if (rows.length !== 1 || !row) {
            throw new Error(`Expected 1 row but got ${rows.length}`);
        }
        return row;
    }

    async function oneOrNone<T extends pg.QueryResultRow>(
        statement: SqlLike,
        schema: z.ZodType<T>,
    ): Promise<T | undefined> {
        const rows = await query<T>(statement, schema);
        if (rows.length === 0) {
            return undefined;
        } else if (rows.length === 1 && rows[0]) {
            return rows[0];
        }
        throw new Error(`Expected 0 or 1 row but got ${rows.length}`);
    }

    async function many<T extends pg.QueryResultRow>(
        statement: SqlLike,
        schema: z.ZodType<T>,
    ): Promise<T[]> {
        return query<T>(statement, schema);
    }

    async function tx<T>(callback: () => Promise<T>): Promise<T> {
        return dbPool.transaction<T>(callback);
    }

    return { none, one, oneOrNone, many, tx };
}
