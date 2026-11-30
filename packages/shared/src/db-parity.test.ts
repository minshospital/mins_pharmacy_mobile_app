import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CUSTOMER_NOTIFY_STATES } from "./notifications.ts";
import { ACTOR_ROLES, ORDER_STATES, listTransitions } from "./order-state.ts";

const migrationsDir = new URL("../../../supabase/migrations/", import.meta.url);

function readMigration(name: string): string {
  return readFileSync(new URL(name, migrationsDir), "utf8");
}

const foundations = readMigration("20261124100001_foundations.sql");
const orders = readMigration("20261124100002_orders.sql");
const pushNotifications = readMigration("20261201100000_push_notifications.sql");

function enumValues(sql: string, enumName: string): string[] {
  const match = new RegExp(`create type public\\.${enumName} as enum \\(([^)]*)\\)`).exec(sql);
  if (!match?.[1]) throw new Error(`enum ${enumName} not found in migration`);
  return [...match[1].matchAll(/'([a-z_]+)'/g)].map((m) => m[1] as string);
}

describe("database stays in step with the shared state machine", () => {
  it("has the same order states", () => {
    expect(enumValues(foundations, "order_state")).toEqual([...ORDER_STATES]);
  });

  it("has the same staff roles (system is not a user role)", () => {
    const expected = ACTOR_ROLES.filter((r) => r !== "system");
    expect(enumValues(foundations, "user_role")).toEqual(expected);
  });

  it("has the same transitions, roles and reason rules", () => {
    const rows = [
      ...orders.matchAll(/\('([a-z_]+)', '([a-z_]+)', '\{([a-z_,]+)\}', (true|false)\)/g),
    ].map((m) => ({
      from: m[1],
      to: m[2],
      roles: (m[3] as string).split(",").sort(),
      reasonRequired: m[4] === "true",
    }));

    const expected = listTransitions().map((t) => ({
      from: t.from,
      to: t.to,
      roles: [...t.roles].sort(),
      reasonRequired: t.reasonRequired,
    }));

    expect(rows).toEqual(expected);
  });

  it("queues notifications for the same customer-facing states", () => {
    const match = /notify_customer_states\(\)[\s\S]*?array\[([\s\S]*?)\]/.exec(pushNotifications);
    if (!match?.[1]) throw new Error("notify_customer_states not found in migration");
    const states = [...match[1].matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
    expect(states).toEqual([...CUSTOMER_NOTIFY_STATES]);
  });
});
