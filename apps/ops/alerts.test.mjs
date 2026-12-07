import { describe, expect, it } from "vitest";
import { alertsFor } from "./alerts.mjs";

const row = (name, status, value = "") => ({ group: "G", name, status, value });
const HOUR = 60 * 60 * 1000;

describe("alertsFor", () => {
  it("reports only what's already wrong on the first round", () => {
    const state = new Map();
    expect(
      alertsFor([row("API", "ok", "Up"), row("OpenRouter", "low", "$2.80 left")], state, 0),
    ).toEqual(["⚠️ OpenRouter: Low ($2.80 left)"]);
  });

  it("alerts when a check stays down for two rounds, then once when it recovers", () => {
    const state = new Map();
    alertsFor([row("API", "ok", "Up")], state, 0);
    expect(alertsFor([row("API", "down", "Unreachable")], state, HOUR)).toEqual([]);
    expect(alertsFor([row("API", "down", "Unreachable")], state, 2 * HOUR)).toEqual([
      "⚠️ API: Down (Unreachable)",
    ]);
    expect(alertsFor([row("API", "down", "Unreachable")], state, 3 * HOUR)).toEqual([]);
    expect(alertsFor([row("API", "ok", "Up")], state, 4 * HOUR)).toEqual(["✅ API: OK again (Up)"]);
    expect(alertsFor([row("API", "ok", "Up")], state, 5 * HOUR)).toEqual([]);
  });

  it("says nothing about a check that is down for one round only", () => {
    const state = new Map();
    const ok = row("Keeper", "ok", "0.0385 ETH");
    const blip = row("Keeper", "down", "RPC error");
    alertsFor([ok], state, 0);
    // The night of 2026-12-07: down, fine, down again, fine. Never two rounds in a row.
    expect(alertsFor([blip], state, 1)).toEqual([]);
    expect(alertsFor([ok], state, 2)).toEqual([]);
    expect(alertsFor([blip], state, 3)).toEqual([]);
    expect(alertsFor([ok], state, 4)).toEqual([]);
  });

  it("waits a round before reporting a check that is down at startup", () => {
    const state = new Map();
    expect(alertsFor([row("Keeper", "down", "RPC error")], state, 0)).toEqual([]);
    expect(alertsFor([row("Keeper", "down", "RPC error")], state, 1)).toEqual([
      "⚠️ Keeper: Down (RPC error)",
    ]);
  });

  it("keeps a low check low through a one-round failure, and reports low at once", () => {
    const state = new Map();
    alertsFor([row("Gas", "ok", "0.02 ETH")], state, 0);
    expect(alertsFor([row("Gas", "low", "0.008 ETH")], state, 1)).toEqual([
      "⚠️ Gas: Low (0.008 ETH)",
    ]);
    expect(alertsFor([row("Gas", "down", "RPC error")], state, 2)).toEqual([]);
    expect(alertsFor([row("Gas", "low", "0.008 ETH")], state, 3)).toEqual([]);
  });

  it("reminds once a day while a check stays bad", () => {
    const state = new Map();
    alertsFor([row("Gas", "low", "0.002 ETH")], state, 0);
    expect(alertsFor([row("Gas", "low", "0.002 ETH")], state, 23 * HOUR)).toEqual([]);
    expect(alertsFor([row("Gas", "low", "0.001 ETH")], state, 24 * HOUR)).toEqual([
      "⚠️ Gas: Low (0.001 ETH), still",
    ]);
  });

  it("never alerts on the check-by-hand reminders", () => {
    expect(alertsFor([row("Railway", "manual")], new Map(), 0)).toEqual([]);
  });
});
