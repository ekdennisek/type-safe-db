# Type safe PG

A layer of type safety (zod) on top of database (pg) access methods.

As of 2.0.0 there is no root export - pick one of the two entry points below.

As of 3.0.0 zod is a peer dependency and must be zod 4. Install it alongside
this package, and pass schemas built with that same zod:

```
npm install @ekdennisek/type-safe-db zod
```

## Class-based API

```ts
import { DbPool, Repository } from "@ekdennisek/type-safe-db/repository";

const dbPool = new DbPool();

class UserRepository extends Repository {
    async findAll() {
        return this.any(SQL`SELECT id, name FROM users`, userSchema);
    }
}

const userRepository = new UserRepository(dbPool);
```

## Function-based API

```ts
import { createQueries, DbPool } from "@ekdennisek/type-safe-db/queries";

const { none, one, oneOrNone, many, tx } = createQueries(new DbPool());

const users = await many(SQL`SELECT id, name FROM users`, userSchema);
```

Both APIs share the same `DbPool`, so transactions (`tx`/`transaction`)
propagate to all queries made within the callback via `AsyncLocalStorage`.
