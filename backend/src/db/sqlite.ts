import { DatabaseSync } from "node:sqlite";
import { seed } from "../models/model.ts";
import type { Action, Repository, State } from "../models/model.ts";

export class SqliteRepository implements Repository {
  readonly database: DatabaseSync;
  constructor(path: string) {
    this.database = new DatabaseSync(path);
    this.database.exec("PRAGMA busy_timeout = 5000; CREATE TABLE IF NOT EXISTS state (id INTEGER PRIMARY KEY CHECK(id=1), payload TEXT NOT NULL)");
  }
  async run<T>(write: boolean, action: Action<T>): Promise<T> {
    this.database.exec(write ? "BEGIN IMMEDIATE" : "BEGIN");
    try {
      const saved = this.database.prepare("SELECT payload FROM state WHERE id=1").get();
      const state: State = saved ? { ...seed(), ...JSON.parse(String(saved.payload)) } : seed();
      const result=action(state);
      if (write) {
        this.database.prepare("INSERT INTO state VALUES (1,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload").run(JSON.stringify(state));
      }
      this.database.exec("COMMIT");
      return result;
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }
  }
  close() { this.database.close(); }
}
