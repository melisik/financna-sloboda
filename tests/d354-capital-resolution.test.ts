import { describe, it, expect } from "vitest";
import type { Snapshot } from "../src/domain/model/entities";
import {
  resolvedFireCapital,
  resolvedHistoricalPropertyCapital,
  resolvedTotalCapital,
  compareCapital,
} from "../src/domain/historiaAnalytics";

function makeSnap(overrides: Partial<Snapshot> = {}): Snapshot {
  return {
    id: "s1",
    date: "2026-10-01",
    investmentsCents: 5_000_000,  // 50 000 €
    cashCents: 2_000_000,          // 20 000 €
    createdAt: "2026-10-01T10:00:00.000Z",
    ...overrides,
  };
}

const EUR = (eur: number) => Math.round(eur * 100);

// ─── T1–T3: resolvedFireCapital ───────────────────────────────────────────────

describe("resolvedFireCapital", () => {
  it("T1: vracia uloženú fireCapitalCents", () => {
    const snap = makeSnap({ fireCapitalCents: EUR(70_000) });
    const result = resolvedFireCapital(snap);
    expect(result.valueCents).toBe(EUR(70_000));
    expect(result.known).toBe(true);
    expect(result.source).toBe("stored");
  });

  it("T2: derivuje z investmentsCents + cashCents ak fireCapitalCents chýba", () => {
    const snap = makeSnap(); // bez fireCapitalCents
    const result = resolvedFireCapital(snap);
    expect(result.valueCents).toBe(EUR(50_000) + EUR(20_000));
    expect(result.known).toBe(true);
    expect(result.source).toBe("derived");
  });

  it("T3: vždy vracia known: true pre validovaný snapshot", () => {
    expect(resolvedFireCapital(makeSnap({ fireCapitalCents: 0 })).known).toBe(true);
    expect(resolvedFireCapital(makeSnap()).known).toBe(true);
    expect(resolvedFireCapital(makeSnap({ investmentsCents: 0, cashCents: 0 })).known).toBe(true);
  });
});

// ─── T4–T10: resolvedHistoricalPropertyCapital ────────────────────────────────

describe("resolvedHistoricalPropertyCapital", () => {
  it("T4: Typ C — D-351 breakdown, sumuje len investment items", () => {
    const snap = makeSnap({
      propertyBreakdown: [
        { propertyId: "p1", valueCents: 20_000_000, mortgageBalanceCents: 8_000_000, netValueCents: 12_000_000, propertyPurpose: "investment" },
        { propertyId: "p2", valueCents: 15_000_000, mortgageBalanceCents: 0, netValueCents: 15_000_000, propertyPurpose: "owner_occupied" },
      ],
    });
    const result = resolvedHistoricalPropertyCapital(snap);
    expect(result.valueCents).toBe(12_000_000); // len investment
    expect(result.known).toBe(true);
    expect(result.source).toBe("snapshot_breakdown");
  });

  it("T5: Typ B — breakdown bez propertyPurpose → fallback_zero", () => {
    const snap = makeSnap({
      netPropertyValueCents: 25_000_000, // ALL-properties, nesprávne
      propertyBreakdown: [
        // Starý builder: bez propertyPurpose
        { propertyId: "p1", valueCents: 20_000_000, mortgageBalanceCents: 8_000_000, netValueCents: 12_000_000 } as any,
      ],
    });
    const result = resolvedHistoricalPropertyCapital(snap);
    expect(result.valueCents).toBe(0);
    expect(result.known).toBe(false);
    expect(result.source).toBe("fallback_zero");
  });

  it("T6: Typ A — bez breakdown, bez netPropertyValueCents → fallback_zero", () => {
    const snap = makeSnap(); // žiadne pole pre nehnuteľnosti
    const result = resolvedHistoricalPropertyCapital(snap);
    expect(result.valueCents).toBe(0);
    expect(result.known).toBe(false);
    expect(result.source).toBe("fallback_zero");
  });

  it("T7: bez breakdown, netPropertyValueCents prítomné → uložená hodnota (D-353 path A)", () => {
    const snap = makeSnap({ netPropertyValueCents: EUR(30_000) }); // ručne zadaný snapshot
    const result = resolvedHistoricalPropertyCapital(snap);
    expect(result.valueCents).toBe(EUR(30_000));
    expect(result.known).toBe(true);
    expect(result.source).toBe("snapshot_total");
  });

  it("T8: prázdny propertyBreakdown [] → known: true, valueCents: 0 (žiadne nehnuteľnosti)", () => {
    const snap = makeSnap({ propertyBreakdown: [] });
    const result = resolvedHistoricalPropertyCapital(snap);
    expect(result.valueCents).toBe(0);
    expect(result.known).toBe(true);
    expect(result.source).toBe("snapshot_breakdown");
  });

  it("T9: Typ B — ignoruje netPropertyValueCents aj pri non-D-351 breakdown", () => {
    const snap = makeSnap({
      netPropertyValueCents: EUR(50_000), // zdanlivo prítomné
      propertyBreakdown: [
        { propertyId: "p1", valueCents: 20_000_000, mortgageBalanceCents: 0, netValueCents: 20_000_000 } as any,
      ],
    });
    const result = resolvedHistoricalPropertyCapital(snap);
    expect(result.valueCents).toBe(0);     // NEpoužíva netPropertyValueCents
    expect(result.known).toBe(false);
  });

  it("T10: záporné netValueCents na investment (pod vodou) sa správne sumuje", () => {
    const snap = makeSnap({
      propertyBreakdown: [
        { propertyId: "p1", valueCents: 5_000_000, mortgageBalanceCents: 8_000_000, netValueCents: -3_000_000, propertyPurpose: "investment" },
        { propertyId: "p2", valueCents: 10_000_000, mortgageBalanceCents: 2_000_000, netValueCents: 8_000_000, propertyPurpose: "investment" },
      ],
    });
    const result = resolvedHistoricalPropertyCapital(snap);
    expect(result.valueCents).toBe(5_000_000); // -3 + 8 = 5
    expect(result.known).toBe(true);
  });
});

// ─── T11–T12: resolvedTotalCapital ───────────────────────────────────────────

describe("resolvedTotalCapital", () => {
  it("T11: Typ C — K_nem known → known: true, správny súčet", () => {
    const snap = makeSnap({
      fireCapitalCents: EUR(70_000),
      propertyBreakdown: [
        { propertyId: "p1", valueCents: 20_000_000, mortgageBalanceCents: 5_000_000, netValueCents: 15_000_000, propertyPurpose: "investment" },
      ],
    });
    const result = resolvedTotalCapital(snap);
    expect(result.known).toBe(true);
    expect(result.valueCents).toBe(EUR(70_000) + 15_000_000);
  });

  it("T12: Typ B — K_nem unknown → known: false, valueCents: null (nie nula)", () => {
    const snap = makeSnap({
      fireCapitalCents: EUR(70_000),
      propertyBreakdown: [
        { propertyId: "p1", valueCents: 20_000_000, mortgageBalanceCents: 5_000_000, netValueCents: 15_000_000 } as any,
      ],
    });
    const result = resolvedTotalCapital(snap);
    expect(result.known).toBe(false);
    expect(result.valueCents).toBeNull(); // null, nie nula — nesmie zavádzať volajúcich
    expect(result.fireCapital.valueCents).toBe(EUR(70_000)); // K_FIRE stále known
    expect(result.propertyCapital.known).toBe(false);
  });
});

// ─── T13–T14: compareCapital a porovnávací guard ─────────────────────────────

describe("compareCapital — starý snapshot", () => {
  it("T13: starý snapshot (bez fireCapitalCents) sa NErovná 0, ale derivuje", () => {
    const oldSnap = makeSnap({ investmentsCents: EUR(50_000), cashCents: EUR(20_000) }); // bez fireCapitalCents
    const newSnap = makeSnap({ fireCapitalCents: EUR(80_000), investmentsCents: EUR(60_000), cashCents: EUR(20_000) });
    const result = compareCapital(oldSnap, newSnap);
    expect(result.kFireFrom).toBe(EUR(70_000)); // derived: 50 000 + 20 000
    expect(result.kFireTo).toBe(EUR(80_000));
    expect(result.kFireChange).toBe(EUR(10_000));
  });

  it("T14: resolvedFireCapital.known = true pre starý snapshot — môže sa porovnávať", () => {
    const oldSnap = makeSnap(); // bez fireCapitalCents
    expect(resolvedFireCapital(oldSnap).known).toBe(true);
    // K_FIRE comparison guard: !resolvedFireCapital(snap).known nikdy nenastane pre validný snapshot
    expect(!resolvedFireCapital(oldSnap).known).toBe(false);
  });
});

// ─── T15: D-351 unclassified je platný purpose ───────────────────────────────

describe("resolvedHistoricalPropertyCapital — unclassified purpose", () => {
  it("T15: unclassified je D-351 kompatibilný, nesumuje sa do K_nem", () => {
    const snap = makeSnap({
      propertyBreakdown: [
        { propertyId: "p1", valueCents: 10_000_000, mortgageBalanceCents: 2_000_000, netValueCents: 8_000_000, propertyPurpose: "unclassified" },
        { propertyId: "p2", valueCents: 15_000_000, mortgageBalanceCents: 3_000_000, netValueCents: 12_000_000, propertyPurpose: "investment" },
      ],
    });
    const result = resolvedHistoricalPropertyCapital(snap);
    expect(result.valueCents).toBe(12_000_000); // len investment, nie unclassified
    expect(result.known).toBe(true);
    expect(result.source).toBe("snapshot_breakdown");
  });
});

// ─── T16–T21: P2-01 edge cases — resolvedFireCapital validácia ───────────────

describe("resolvedFireCapital — neplatné vstupné hodnoty (P2-01)", () => {
  it("T16: fireCapitalCents = Infinity → stored odmietnutý, derivuje z komponentov", () => {
    const snap = makeSnap({ fireCapitalCents: Infinity });
    const result = resolvedFireCapital(snap);
    // Infinity nie je safe integer — stored cesta zlyhá
    // investmentsCents=5_000_000 + cashCents=2_000_000 sú platné → derivácia uspeje
    expect(result.known).toBe(true);
    expect(result.source).toBe("derived");
    expect(result.valueCents).toBe(7_000_000);
  });

  it("T17: fireCapitalCents = NaN → stored odmietnutý, derivuje z komponentov", () => {
    const snap = makeSnap({ fireCapitalCents: NaN });
    const result = resolvedFireCapital(snap);
    // NaN nie je safe integer — stored cesta zlyhá; derivácia uspeje
    expect(result.known).toBe(true);
    expect(result.source).toBe("derived");
  });

  it("T18: desatinné fireCapitalCents (1.5) → known: false (derivuje z investmentsCents+cashCents)", () => {
    const snap = makeSnap({ fireCapitalCents: 1.5 });
    const result = resolvedFireCapital(snap);
    // Stored 1.5 je odmietnutý; derivovaná cesta: 5_000_000 + 2_000_000 = 7_000_000
    expect(result.known).toBe(true);
    expect(result.source).toBe("derived");
    expect(result.valueCents).toBe(7_000_000);
  });

  it("T19: nebezpečne veľké fireCapitalCents (2^53) → known: false pre stored, derivuje", () => {
    const snap = makeSnap({ fireCapitalCents: Math.pow(2, 53) }); // nie je safe integer
    const result = resolvedFireCapital(snap);
    // Stored odmietnutý; derivovaná cesta funguje
    expect(result.source).toBe("derived");
    expect(result.known).toBe(true);
  });

  it("T20: neplatné investmentsCents (Infinity) → known: false (žiadna platná cesta)", () => {
    const snap = makeSnap({ investmentsCents: Infinity, cashCents: 2_000_000 }) as any;
    const result = resolvedFireCapital(snap);
    expect(result.known).toBe(false);
    expect(result.source).toBe("unknown");
  });

  it("T21: prekročenie bezpečného rozsahu súčtu investmentsCents+cashCents → known: false", () => {
    const MAX = Number.MAX_SAFE_INTEGER;
    const snap = makeSnap({ investmentsCents: MAX, cashCents: MAX }) as any;
    const result = resolvedFireCapital(snap);
    expect(result.known).toBe(false);
    expect(result.source).toBe("unknown");
  });
});

// ─── T22–T25: P2-02 edge cases — resolvedHistoricalPropertyCapital validácia ──

describe("resolvedHistoricalPropertyCapital — neplatné vstupné hodnoty (P2-02)", () => {
  it("T22: desatinné netValueCents (1.5) → D-351 brána zlyhá → fallback_zero", () => {
    const snap = makeSnap({
      propertyBreakdown: [
        { propertyId: "p1", valueCents: 10_000_000, mortgageBalanceCents: 0, netValueCents: 1.5, propertyPurpose: "investment" } as any,
      ],
    });
    const result = resolvedHistoricalPropertyCapital(snap);
    expect(result.known).toBe(false);
    expect(result.source).toBe("fallback_zero");
  });

  it("T23: netValueCents = Infinity → D-351 brána zlyhá → fallback_zero", () => {
    const snap = makeSnap({
      propertyBreakdown: [
        { propertyId: "p1", valueCents: 10_000_000, mortgageBalanceCents: 0, netValueCents: Infinity, propertyPurpose: "investment" } as any,
      ],
    });
    const result = resolvedHistoricalPropertyCapital(snap);
    expect(result.known).toBe(false);
    expect(result.source).toBe("fallback_zero");
  });

  it("T24: prekročenie bezpečného rozsahu súčtu K_nem → known: false", () => {
    const MAX = Number.MAX_SAFE_INTEGER;
    const snap = makeSnap({
      propertyBreakdown: [
        { propertyId: "p1", valueCents: 20_000_000, mortgageBalanceCents: 0, netValueCents: MAX, propertyPurpose: "investment" },
        { propertyId: "p2", valueCents: 20_000_000, mortgageBalanceCents: 0, netValueCents: MAX, propertyPurpose: "investment" },
      ],
    });
    const result = resolvedHistoricalPropertyCapital(snap);
    expect(result.known).toBe(false);
    expect(result.source).toBe("fallback_zero");
  });

  it("T25: neplatné stored netPropertyValueCents (Infinity) → fallback_zero", () => {
    const snap = makeSnap({ netPropertyValueCents: Infinity });
    const result = resolvedHistoricalPropertyCapital(snap);
    expect(result.known).toBe(false);
    expect(result.source).toBe("fallback_zero");
  });
});

// ─── T26–T27: P2-03 edge cases — resolvedTotalCapital null kontrakt ──────────

describe("resolvedTotalCapital — null kontrakt a bezpečný rozsah (P2-03)", () => {
  it("T26: neznáme K_total nesmie vrátiť číselnú nulu — vracia null", () => {
    const snap = makeSnap({
      fireCapitalCents: EUR(70_000),
      propertyBreakdown: [
        { propertyId: "p1", valueCents: 10_000_000, mortgageBalanceCents: 0, netValueCents: 15_000_000 } as any, // bez propertyPurpose
      ],
    });
    const result = resolvedTotalCapital(snap);
    expect(result.known).toBe(false);
    expect(result.valueCents).toBeNull(); // nie 0, nie číslo
    expect(result.fireCapital.valueCents).toBe(EUR(70_000)); // K_FIRE je stále known
  });

  it("T27: prekročenie bezpečného rozsahu K_total → known: false, valueCents: null", () => {
    const MAX = Number.MAX_SAFE_INTEGER;
    const snap = makeSnap({
      fireCapitalCents: MAX,
      propertyBreakdown: [
        { propertyId: "p1", valueCents: 20_000_000, mortgageBalanceCents: 0, netValueCents: MAX, propertyPurpose: "investment" },
      ],
    });
    const result = resolvedTotalCapital(snap);
    expect(result.known).toBe(false);
    expect(result.valueCents).toBeNull();
  });
});

// ─── T28: P3-01 — kFireChangePercent null pri nulovom základe ────────────────

describe("compareCapital — kFireChangePercent null pri nulovom K_FIRE (P3-01)", () => {
  it("T28: kFireFrom = 0 → kFireChangePercent: null (nie 0 %)", () => {
    const from = makeSnap({ investmentsCents: 0, cashCents: 0 }); // K_FIRE = 0
    const to = makeSnap({ fireCapitalCents: EUR(10_000) });
    const result = compareCapital(from, to);
    expect(result.kFireFrom).toBe(0);
    expect(result.kFireChange).toBe(EUR(10_000));
    expect(result.kFireChangePercent).toBeNull(); // nie 0, pretože základ je nula
  });
});

// ─── T29: záporné platné netValueCents sú platné (overenie po P2-02) ─────────
// Pozn.: T10 existuje, tento test overuje P2-02 validáciu so zápornou hodnotou

describe("resolvedHistoricalPropertyCapital — záporné platné netValueCents po P2-02", () => {
  it("T29: záporné netValueCents sú Number.isSafeInteger → platné", () => {
    const snap = makeSnap({
      propertyBreakdown: [
        { propertyId: "p1", valueCents: 5_000_000, mortgageBalanceCents: 8_000_000, netValueCents: -3_000_000, propertyPurpose: "investment" },
      ],
    });
    const result = resolvedHistoricalPropertyCapital(snap);
    expect(result.known).toBe(true); // záporné je safe integer — platné
    expect(result.valueCents).toBe(-3_000_000);
    expect(result.source).toBe("snapshot_breakdown");
  });
});

// ─── T30: desatinné stored netPropertyValueCents sú odmietnuté (P2-02) ───────

describe("resolvedHistoricalPropertyCapital — desatinné stored netPropertyValueCents", () => {
  it("T30: stored netPropertyValueCents = 1.5 → fallback_zero (Number.isSafeInteger = false)", () => {
    const snap = makeSnap({ netPropertyValueCents: 1.5 });
    const result = resolvedHistoricalPropertyCapital(snap);
    expect(result.known).toBe(false);
    expect(result.source).toBe("fallback_zero");
  });
});
