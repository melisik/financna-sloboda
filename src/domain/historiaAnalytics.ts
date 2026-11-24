import type { Snapshot, Transaction, BudgetCategory, PropertyPurpose } from "./model/entities";
import type { EvaluatedPropertyValue } from "./evaluatedPropertyValue";
import { historyShift, type HistoryShift } from "./progressHistory";
import type { GoalDisplay } from "./goalDisplay";

/** Snapshot s informáciou o deduplikácii a stave úplnosti. */
export interface SnapshotWithMeta {
  snapshot: Snapshot;
  isDuplicate: boolean; // true = bol vytesnaný deduplikáciou (existuje novší v tom istom mesiaci)
  isIncomplete: boolean; // true = chýbajú finančné údaje (staré snapshoty pred D-116)
}

/** Deduplikuj auto snapshoty v rámci kalendárneho mesiaca. */
export function deduplicateSnapshots(snapshots: Snapshot[]): SnapshotWithMeta[] {
  // Zoskup snapshoty podľa roku-mesiaca
  const byMonth: Record<string, SnapshotWithMeta[]> = {};

  snapshots.forEach((snap) => {
    const month = snap.date.substring(0, 7); // YYYY-MM
    const isAuto = snap.auto ?? false;

    if (!byMonth[month]) byMonth[month] = [];

    byMonth[month].push({
      snapshot: snap,
      isDuplicate: false,
      // Snapshot je úplný, keď má K_FIRE (aj 0) a aspoň jeden historický údaj o majetku.
      // Chýba K_FIRE = vždy neúplný. Bez breakdown údajov = staré snapshot pred D-116.
      isIncomplete:
        snap.fireCapitalCents === undefined ||
        snap.fireCapitalCents === null ||
        (!snap.propertyBreakdown && !snap.liabilityBreakdown && !snap.netPropertyValueCents && !snap.totalNetWorthCents),
    });
  });

  // Deduplikuj auto snapshoty v každom mesiaci
  Object.values(byMonth).forEach((month) => {
    const auto = month.filter((m) => m.snapshot.auto ?? false);
    const manual = month.filter((m) => !(m.snapshot.auto ?? false));

    if (auto.length > 1) {
      // Udržaj iba posledný (najnovší podľa createdAt), ostatné označ ako duplicate
      const sorted = auto.sort((a, b) => b.snapshot.createdAt.localeCompare(a.snapshot.createdAt));
      const kept = sorted[0];

      for (let i = 1; i < sorted.length; i++) {
        sorted[i].isDuplicate = true;
      }
    }

    // Manuálne snapshoty sa nikdy neduplikujú — všetky sú aktívne
    manual.forEach((m) => {
      m.isDuplicate = false;
    });
  });

  // Vráť všetky snapshoty, zoradené od najnovšej podľa createdAt
  const all = Object.values(byMonth).flat();
  return all.sort((a, b) => b.snapshot.createdAt.localeCompare(a.snapshot.createdAt));
}

/** Návratový typ pre celkovú históriu (snapshoty + transakcie). */
export interface HistoryView {
  snapshots: SnapshotWithMeta[];
  transactions: Transaction[];
}

/** Vytvor kompletný prehľad histórie — snapshoty (deduplikované) + transakcie. */
export function buildHistoryView(snapshots: Snapshot[], transactions: Transaction[]): HistoryView {
  return {
    snapshots: deduplicateSnapshots(snapshots),
    transactions: [...transactions].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
  };
}

/** Suma výdavkov v období (medzi dátumami, vrátane). */
export function expensesInPeriod(transactions: Transaction[], from: string, to: string): number {
  return transactions
    .filter((t) => t.type === "vydavok" && t.date >= from && t.date <= to)
    .reduce((sum, t) => sum + t.amountCents, 0);
}

/** Priemer mesačných výdavkov za období. */
export function averageMonthlyExpenses(transactions: Transaction[], from: string, to: string): number {
  const months = new Set<string>();
  transactions
    .filter((t) => t.type === "vydavok" && t.date >= from && t.date <= to)
    .forEach((t) => months.add(t.date.substring(0, 7)));

  const totalExpenses = expensesInPeriod(transactions, from, to);
  return months.size > 0 ? Math.round(totalExpenses / months.size) : 0;
}

/** Porovnanie K_FIRE medzi dvoma snímkami (vrátane % zmeny). */
export interface CapitalComparison {
  fromSnapshot: Snapshot;
  toSnapshot: Snapshot;
  kFireFrom: number; // v centoch
  kFireTo: number; // v centoch
  kFireChange: number; // v centoch (kladné = rast)
  kFireChangePercent: number | null; // percenta (2 desatinné miesta); null ak počiatočná hodnota je nula
}

export function compareCapital(from: Snapshot, to: Snapshot): CapitalComparison {
  const kFireFrom = resolvedFireCapital(from).valueCents;
  const kFireTo = resolvedFireCapital(to).valueCents;
  const change = kFireTo - kFireFrom;
  const changePercent = kFireFrom > 0 ? (change / kFireFrom) * 100 : null;

  return {
    fromSnapshot: from,
    toSnapshot: to,
    kFireFrom,
    kFireTo,
    kFireChange: change,
    kFireChangePercent: changePercent !== null ? Math.round(changePercent * 100) / 100 : null,
  };
}

// D-354: D-351 valid purposes (mirrors evaluatedPropertyValue.ts)
const D351_PURPOSES = new Set<PropertyPurpose>(["owner_occupied", "investment", "unclassified"]);

/**
 * D-354: Spoľahlivá hodnota K_FIRE z jedného snímku.
 * Priorita 1: uložený fireCapitalCents (D-116).
 * Priorita 2: derivácia z investmentsCents + cashCents (required fields, vždy prítomné).
 * Vždy vracia known: true pre validovaný snapshot.
 */
export function resolvedFireCapital(snap: Snapshot): { valueCents: number; known: boolean; source: "stored" | "derived" | "unknown" } {
  // Stored: safe non-negative integer — guards Infinity, NaN, decimals, negative, unsafe-large values
  if (typeof snap.fireCapitalCents === "number" && Number.isSafeInteger(snap.fireCapitalCents) && snap.fireCapitalCents >= 0) {
    return { valueCents: snap.fireCapitalCents, known: true, source: "stored" };
  }
  // Derived: both components and their sum must be safe non-negative integers
  if (Number.isSafeInteger(snap.investmentsCents) && snap.investmentsCents >= 0 &&
      Number.isSafeInteger(snap.cashCents) && snap.cashCents >= 0) {
    const derived = snap.investmentsCents + snap.cashCents;
    if (Number.isSafeInteger(derived)) {
      return { valueCents: derived, known: true, source: "derived" };
    }
  }
  return { valueCents: 0, known: false, source: "unknown" };
}

/**
 * D-354 / D-353: Spoľahlivá historická hodnota K_nem z jedného snímku.
 * Brána D-351 kompatibility: všetky propertyBreakdown items musia mať propertyPurpose.
 * - breakdown D-351 kompatibilný → suma investment items (path B)
 * - breakdown existuje, ale NIE D-351 → fallback_zero (Type B ochrana, ignoruje netPropertyValueCents)
 * - bez breakdown, netPropertyValueCents prítomné → uložená hodnota (D-353 path A, ručný snapshot)
 * - inak → fallback_zero
 */
export function resolvedHistoricalPropertyCapital(
  snap: Pick<Snapshot, "propertyBreakdown" | "netPropertyValueCents">
): EvaluatedPropertyValue {
  const breakdown = snap.propertyBreakdown;

  if (Array.isArray(breakdown)) {
    const isD351Compliant = breakdown.every(
      (item) =>
        item !== null &&
        typeof item === "object" &&
        D351_PURPOSES.has(item.propertyPurpose as PropertyPurpose) &&
        Number.isSafeInteger(item.netValueCents)
    );
    if (isD351Compliant) {
      const valueCents = breakdown
        .filter((item) => item.propertyPurpose === "investment")
        .reduce((sum, item) => sum + item.netValueCents, 0);
      if (!Number.isSafeInteger(valueCents)) {
        return { valueCents: 0, known: false, source: "fallback_zero" };
      }
      return { valueCents, known: true, source: "snapshot_breakdown" };
    }
    return { valueCents: 0, known: false, source: "fallback_zero" };
  }

  const stored = snap.netPropertyValueCents;
  if (typeof stored === "number" && Number.isSafeInteger(stored)) {
    return { valueCents: stored, known: true, source: "snapshot_total" };
  }

  return { valueCents: 0, known: false, source: "fallback_zero" };
}

/** D-354: K_total z jedného snímku. valueCents je null keď known je false — nikdy nenahrádzaj neznáme K_nem nulou. */
export interface ResolvedTotalCapital {
  valueCents: number | null;
  known: boolean;
  fireCapital: ReturnType<typeof resolvedFireCapital>;
  propertyCapital: EvaluatedPropertyValue;
}

export function resolvedTotalCapital(snap: Snapshot): ResolvedTotalCapital {
  const fireCapital = resolvedFireCapital(snap);
  const propertyCapital = resolvedHistoricalPropertyCapital(snap);
  if (!fireCapital.known || !propertyCapital.known) {
    return { valueCents: null, known: false, fireCapital, propertyCapital };
  }
  const total = fireCapital.valueCents + propertyCapital.valueCents;
  if (!Number.isSafeInteger(total)) {
    return { valueCents: null, known: false, fireCapital, propertyCapital };
  }
  return { valueCents: total, known: true, fireCapital, propertyCapital };
}

/** Príjmy a výdavky podľa mesiaca. */
export interface MonthlyIncomeExpense {
  month: string; // YYYY-MM
  incomeCents: number;
  expenseCents: number;
  netCents: number; // príjmy - výdavky
}

export function monthlyIncomeExpense(transactions: Transaction[]): MonthlyIncomeExpense[] {
  const byMonth: Record<string, MonthlyIncomeExpense> = {};

  transactions.forEach((t) => {
    const month = t.date.substring(0, 7);
    if (!byMonth[month]) {
      byMonth[month] = { month, incomeCents: 0, expenseCents: 0, netCents: 0 };
    }

    if (t.type === "prijem") {
      byMonth[month].incomeCents += t.amountCents;
    } else if (t.type === "vydavok") {
      byMonth[month].expenseCents += t.amountCents;
    }
  });

  return Object.values(byMonth)
    .map((m) => ({
      ...m,
      netCents: m.incomeCents - m.expenseCents,
    }))
    .sort((a, b) => a.month.localeCompare(b.month));
}

/** Výdavky podľa kategórií (s nezaradenými). */
export interface ExpenseByCategory {
  category: BudgetCategory | "nezaradené";
  amountCents: number;
  percentOfTotal: number;
}

export function expenseByCategory(transactions: Transaction[]): ExpenseByCategory[] {
  const byCategory: Record<string, number> = {};
  let totalExpenses = 0;

  transactions
    .filter((t) => t.type === "vydavok")
    .forEach((t) => {
      const cat = t.category ?? "nezaradené";
      byCategory[cat] = (byCategory[cat] ?? 0) + t.amountCents;
      totalExpenses += t.amountCents;
    });

  return Object.entries(byCategory)
    .map(([cat, amount]) => ({
      category: cat as BudgetCategory | "nezaradené",
      amountCents: amount,
      percentOfTotal: totalExpenses > 0 ? Math.round((amount / totalExpenses) * 10000) / 100 : 0,
    }))
    .sort((a, b) => b.amountCents - a.amountCents);
}

/** Percentuálna zmena medzi dvoma hodnotami (bez zavádzajúcich % pri nulová základni). */
export function percentageChange(from: number, to: number): number | null {
  if (from === 0) return null; // Bez zavádzajúcich %
  return Math.round(((to - from) / Math.abs(from)) * 10000) / 100;
}

/** Posun finančného cieľa cez snapshoty (ak sú vstupy korektné). */
export function goalShiftFromSnapshots(snapshots: Snapshot[], goals: Array<{ date: string; goal: GoalDisplay | null }>): HistoryShift | null {
  // Snapshoty musia mať `date` a `createdAt` — tie sa konvertujú na `annualOverview` formát
  const rows = snapshots
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((snap) => ({
      date: snap.date,
      goal: null as GoalDisplay | null, // Snapshoty samy nesmú mať cieľ — cieľ je v `goals`
    }));

  // Ak existujú ciele, spoj ich s prvým a posledným snímkom
  if (rows.length >= 2 && goals.length > 0) {
    const goalByDate = new Map(goals.map((g) => [g.date, g.goal]));
    rows[0].goal = goalByDate.get(rows[0].date) ?? null;
    rows[rows.length - 1].goal = goalByDate.get(rows[rows.length - 1].date) ?? null;
  }

  return rows.length >= 1 ? historyShift(rows) : null;
}
