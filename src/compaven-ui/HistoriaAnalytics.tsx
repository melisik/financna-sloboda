import { useState } from "react";
import type { AppData } from "../storage/types";
import { buildHistoryView, compareCapital, expensesInPeriod, averageMonthlyExpenses, monthlyIncomeExpense, expenseByCategory, percentageChange, goalShiftFromSnapshots, resolvedFireCapital, resolvedHistoricalPropertyCapital, type SnapshotWithMeta } from "../domain/historiaAnalytics";
import { CSSProperties } from "react";
import { HistoricalPropertyDataNotice } from "../ui/kit/HistoricalPropertyDataNotice";

interface HistoriaAnalyticsProps {
  data: AppData;
}

export function HistoriaAnalytics({ data }: HistoriaAnalyticsProps) {
  const [activeTab, setActiveTab] = useState<"snapshots" | "transactions" | "analytics">("snapshots");
  const [selectedMonth1, setSelectedMonth1] = useState<string>("");
  const [selectedMonth2, setSelectedMonth2] = useState<string>("");
  const [selectedYear1, setSelectedYear1] = useState<string>("");
  const [selectedYear2, setSelectedYear2] = useState<string>("");

  const history = buildHistoryView(data.snapshots ?? [], data.transactions ?? []);
  const latestCompleteSnapshot = history.snapshots
    .filter((meta) => !meta.isIncomplete)
    .map((meta) => meta.snapshot)
    .sort((a, b) => a.date.localeCompare(b.date))
    .at(-1) ?? null;
  const latestHistoricalNem = latestCompleteSnapshot ? resolvedHistoricalPropertyCapital(latestCompleteSnapshot) : null;
  const hasHistoricalNemFallback = history.snapshots.some((meta) => !meta.isIncomplete && !resolvedHistoricalPropertyCapital(meta.snapshot).known);

  const sectionStyle: CSSProperties = {
    background: "#FFFFFF",
    borderRadius: "12px",
    padding: "24px",
    border: "1px solid #E5E7EB",
    boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
    marginBottom: "24px",
  };

  const tabStyle: CSSProperties = {
    display: "flex",
    gap: "12px",
    marginBottom: "24px",
    borderBottom: "1px solid #E5E7EB",
  };

  const tabButtonStyle = (active: boolean): CSSProperties => ({
    padding: "12px 16px",
    border: "none",
    background: "transparent",
    color: active ? "#2563EB" : "#6B7280",
    fontWeight: active ? "600" : "500",
    borderBottom: active ? "2px solid #2563EB" : "none",
    cursor: "pointer",
    fontSize: "14px",
  });

  const snapshotCardStyle: CSSProperties = {
    padding: "16px",
    border: "1px solid #E5E7EB",
    borderRadius: "8px",
    marginBottom: "16px",
    background: "#F9FAFB",
  };

  const snapshotHeaderStyle: CSSProperties = {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "start",
    marginBottom: "12px",
  };

  const snapshotMetaStyle: CSSProperties = {
    fontSize: "12px",
    color: "#6B7280",
    marginBottom: "8px",
  };

  const snapshotValueStyle: CSSProperties = {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: "12px",
    marginTop: "12px",
  };

  const valueBoxStyle: CSSProperties = {
    padding: "12px",
    background: "#FFFFFF",
    borderRadius: "6px",
    border: "1px solid #E5E7EB",
  };

  const valueLabelStyle: CSSProperties = {
    fontSize: "11px",
    color: "#6B7280",
    textTransform: "uppercase",
    marginBottom: "4px",
  };

  const valueTextStyle: CSSProperties = {
    fontSize: "16px",
    fontWeight: "600",
    color: "#111827",
  };

  const incompleteWarning: CSSProperties = {
    padding: "12px",
    background: "#FFFBEB",
    border: "1px solid #FDE68A",
    borderRadius: "6px",
    color: "#78350F",
    fontSize: "12px",
    marginTop: "8px",
  };

  const duplicateWarning: CSSProperties = {
    padding: "8px",
    background: "#FEE2E2",
    border: "1px solid #FECACA",
    borderRadius: "6px",
    color: "#991B1B",
    fontSize: "12px",
    marginTop: "8px",
  };

  const transactionRowStyle: CSSProperties = {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "12px",
    borderBottom: "1px solid #E5E7EB",
    fontSize: "13px",
  };

  const transactionDateStyle: CSSProperties = {
    fontWeight: "600",
    color: "#111827",
    width: "80px",
  };

  const transactionTypeStyle: CSSProperties = {
    color: "#6B7280",
    fontSize: "12px",
    width: "100px",
  };

  const transactionAmountStyle: CSSProperties = {
    fontWeight: "600",
    textAlign: "right",
    minWidth: "120px",
  };

  const analyticsGridStyle: CSSProperties = {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: "24px",
    marginBottom: "24px",
  };

  const analyticsCardStyle: CSSProperties = {
    padding: "20px",
    background: "#F9FAFB",
    border: "1px solid #E5E7EB",
    borderRadius: "8px",
  };

  const analyticsLabelStyle: CSSProperties = {
    fontSize: "12px",
    color: "#6B7280",
    textTransform: "uppercase",
    marginBottom: "8px",
  };

  const analyticsValueStyle: CSSProperties = {
    fontSize: "28px",
    fontWeight: "700",
    color: "#111827",
  };

  const formatEur = (cents: number): string => {
    return (cents / 100).toLocaleString("sk-SK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const formatMonth = (dateStr: string): string => {
    const date = new Date(dateStr + "T00:00:00Z");
    return date.toLocaleString("sk-SK", { year: "numeric", month: "long", day: "numeric" });
  };

  const formatType = (type: string): string => {
    const types: Record<string, string> = {
      sporenie: "Sporenie",
      investicia: "Investícia",
      vydavok: "Výdavok",
      rezerva: "Rezerva",
      vyber_rezervy: "Výber rezervy",
      prijem: "Príjem",
    };
    return types[type] || type;
  };

  return (
    <div style={{ padding: "32px", background: "#FAFBFC", minHeight: "100vh" }}>
      <h1 style={{ fontSize: "28px", color: "#111827", margin: "0 0 8px 0" }}>História & Analýzy</h1>
      <p style={{ color: "#6B7280", margin: "0 0 24px 0", fontSize: "14px" }}>Prehľad vašich finančných snímkov, transakcií a analytík</p>

      {/* Záložky */}
      <div style={tabStyle}>
        <button style={tabButtonStyle(activeTab === "snapshots")} onClick={() => setActiveTab("snapshots")}>
          Finančné snímky ({history.snapshots.length})
        </button>
        <button style={tabButtonStyle(activeTab === "transactions")} onClick={() => setActiveTab("transactions")}>
          Transakcie ({history.transactions.length})
        </button>
        <button style={tabButtonStyle(activeTab === "analytics")} onClick={() => setActiveTab("analytics")}>
          Analýzy
        </button>
      </div>

      {/* TAB: Snapshoty */}
      {activeTab === "snapshots" && (
        <div>
          {history.snapshots.length === 0 ? (
            <div style={sectionStyle}>
              <p style={{ color: "#6B7280", margin: 0 }}>Zatiaľ nie sú uložené žiadne finančné snímky.</p>
            </div>
          ) : (
            history.snapshots.map((meta) => (
              <div key={meta.snapshot.id} style={snapshotCardStyle}>
                <div style={snapshotHeaderStyle}>
                  <div>
                    <div style={{ fontSize: "14px", fontWeight: "600", color: "#111827" }}>
                      Vyhodnotenie z {formatMonth(meta.snapshot.date)}
                    </div>
                    <div style={snapshotMetaStyle}>
                      Uložené: {new Date(meta.snapshot.createdAt).toLocaleString("sk-SK")}
                    </div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    {meta.snapshot.auto && <span style={{ fontSize: "11px", color: "#6B7280" }}>🤖 Automatické</span>}
                    {!meta.snapshot.auto && <span style={{ fontSize: "11px", color: "#6B7280" }}>✍️ Manuálne</span>}
                  </div>
                </div>

                {meta.isDuplicate && <div style={duplicateWarning}>⚠️ Tento snímok bol vytesnaný deduplikáciou (existuje novší v tom istom mesiaci).</div>}
                {meta.isIncomplete && <div style={incompleteWarning}>⚠️ Historicky neúplný snímok — chýbajú finančné údaje. Údaje sa nemôžu prepočítavať.</div>}

                {!meta.isIncomplete && (
                  <div style={snapshotValueStyle}>
                    <div style={valueBoxStyle}>
                      <div style={valueLabelStyle}>K_FIRE (investície + hotovosť)</div>
                      <div style={valueTextStyle}>€ {formatEur(meta.snapshot.fireCapitalCents ?? 0)}</div>
                    </div>
                    <div style={valueBoxStyle}>
                      <div style={valueLabelStyle}>K_nem (čistá hodnota investičných nehnuteľností)</div>
                      <div style={valueTextStyle}>€ {formatEur(resolvedHistoricalPropertyCapital(meta.snapshot).valueCents)}</div>
                    </div>
                    <div style={valueBoxStyle}>
                      <div style={valueLabelStyle}>K_inv (investície)</div>
                      <div style={valueTextStyle}>€ {formatEur(meta.snapshot.investmentsCents)}</div>
                    </div>
                    <div style={valueBoxStyle}>
                      <div style={valueLabelStyle}>K_cash (hotovosť)</div>
                      <div style={valueTextStyle}>€ {formatEur(meta.snapshot.cashCents)}</div>
                    </div>
                  </div>
                )}
                {!meta.isIncomplete && !resolvedHistoricalPropertyCapital(meta.snapshot).known && <HistoricalPropertyDataNotice />}
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB: Transakcie */}
      {activeTab === "transactions" && (
        <div style={sectionStyle}>
          {history.transactions.length === 0 ? (
            <p style={{ color: "#6B7280", margin: 0 }}>Zatiaľ nie sú zapisané žiadne transakcie.</p>
          ) : (
            <div>
              <div style={{ display: "flex", fontWeight: "600", borderBottom: "2px solid #E5E7EB", padding: "12px", fontSize: "13px" }}>
                <div style={{ width: "80px" }}>Dátum</div>
                <div style={{ width: "100px" }}>Typ</div>
                <div style={{ flex: 1 }}>Poznámka</div>
                <div style={{ textAlign: "right", minWidth: "120px" }}>Suma</div>
              </div>
              {history.transactions.map((t) => (
                <div key={t.id} style={transactionRowStyle}>
                  <div style={transactionDateStyle}>{t.date}</div>
                  <div style={transactionTypeStyle}>{formatType(t.type)}</div>
                  <div style={{ flex: 1, color: "#6B7280", fontSize: "12px" }}>{t.note || t.category || "—"}</div>
                  <div style={transactionAmountStyle}>€ {formatEur(t.amountCents)}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: Analýzy */}
      {activeTab === "analytics" && (
        <div>
          {hasHistoricalNemFallback && <HistoricalPropertyDataNotice />}
          {/* Príjmy a výdavky mesiacov s výberom porovnania */}
          {history.transactions.length > 0 && (
            <div style={sectionStyle}>
              <h3 style={{ margin: "0 0 16px 0", fontSize: "16px", color: "#111827" }}>Príjmy a výdavky podľa mesiacov</h3>

              {/* Výber mesiacov na porovnanie */}
              <div style={{ marginBottom: "16px", padding: "12px", background: "#F3F4F6", borderRadius: "6px" }}>
                <div style={{ fontSize: "13px", fontWeight: "600", marginBottom: "8px" }}>Porovnať dva mesiace:</div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: "8px" }}>
                  <select
                    value={selectedMonth1}
                    onChange={(e) => setSelectedMonth1(e.target.value)}
                    style={{
                      padding: "8px",
                      borderRadius: "4px",
                      border: "1px solid #D1D5DB",
                      fontSize: "12px",
                    }}
                  >
                    <option value="">— Mesiac 1 —</option>
                    {monthlyIncomeExpense(history.transactions).map((m) => (
                      <option key={m.month} value={m.month}>
                        {m.month}
                      </option>
                    ))}
                  </select>
                  <select
                    value={selectedMonth2}
                    onChange={(e) => setSelectedMonth2(e.target.value)}
                    style={{
                      padding: "8px",
                      borderRadius: "4px",
                      border: "1px solid #D1D5DB",
                      fontSize: "12px",
                    }}
                  >
                    <option value="">— Mesiac 2 —</option>
                    {monthlyIncomeExpense(history.transactions).map((m) => (
                      <option key={m.month} value={m.month}>
                        {m.month}
                      </option>
                    ))}
                  </select>
                  <span style={{ color: "#6B7280", fontSize: "12px", alignSelf: "center" }}>
                    {selectedMonth1 && selectedMonth2
                      ? (() => {
                          const m1 = monthlyIncomeExpense(history.transactions).find((m) => m.month === selectedMonth1);
                          const m2 = monthlyIncomeExpense(history.transactions).find((m) => m.month === selectedMonth2);
                          const expChange = percentageChange(m1?.expenseCents ?? 0, m2?.expenseCents ?? 0);
                          return expChange !== null ? `Výdavky: ${expChange > 0 ? "+" : ""}${expChange}%` : "—";
                        })()
                      : ""}
                  </span>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "80px 1fr 1fr 1fr", gap: "8px", fontSize: "13px" }}>
                <div style={{ fontWeight: "600", color: "#6B7280", textTransform: "uppercase" }}>Mesiac</div>
                <div style={{ fontWeight: "600", color: "#6B7280", textTransform: "uppercase" }}>Príjmy</div>
                <div style={{ fontWeight: "600", color: "#6B7280", textTransform: "uppercase" }}>Výdavky</div>
                <div style={{ fontWeight: "600", color: "#6B7280", textTransform: "uppercase" }}>Saldo</div>
                {monthlyIncomeExpense(history.transactions).map((m) => (
                  <div key={m.month} style={{ display: "contents" }}>
                    <div style={{ fontWeight: "600" }}>{m.month}</div>
                    <div style={{ color: "#15803D" }}>€ {formatEur(m.incomeCents)}</div>
                    <div style={{ color: "#DC2626" }}>€ {formatEur(m.expenseCents)}</div>
                    <div style={{ color: m.netCents >= 0 ? "#15803D" : "#DC2626", fontWeight: "600" }}>€ {formatEur(m.netCents)}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Výdavky podľa kategórií */}
          {history.transactions.some((t) => t.type === "vydavok") && (
            <div style={sectionStyle}>
              <h3 style={{ margin: "0 0 16px 0", fontSize: "16px", color: "#111827" }}>Výdavky podľa kategórií</h3>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 120px 80px", gap: "12px", fontSize: "13px" }}>
                <div style={{ fontWeight: "600", color: "#6B7280", textTransform: "uppercase" }}>Kategória</div>
                <div style={{ fontWeight: "600", color: "#6B7280", textTransform: "uppercase" }}>Suma</div>
                <div style={{ fontWeight: "600", color: "#6B7280", textTransform: "uppercase" }}>%</div>
                {expenseByCategory(history.transactions).map((cat) => (
                  <div key={cat.category} style={{ display: "contents" }}>
                    <div>{cat.category}</div>
                    <div>€ {formatEur(cat.amountCents)}</div>
                    <div style={{ fontWeight: "600" }}>{cat.percentOfTotal}%</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Vývoj K-hodnôt z snímkov */}
          {history.snapshots.length >= 2 && (
            <div style={sectionStyle}>
              <h3 style={{ margin: "0 0 16px 0", fontSize: "16px", color: "#111827" }}>Vývoj finančného kapitálu</h3>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: "16px", marginTop: "16px" }}>
                {/* K_FIRE */}
                <div style={{ ...analyticsCardStyle, gridColumn: "1 / -1" }}>
                  <div style={analyticsLabelStyle}>K_FIRE (investície + hotovosť) — časový rad</div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: "8px", marginTop: "12px" }}>
                    {history.snapshots
                      .filter((m) => !m.isIncomplete)
                      .map((m) => (
                        <div
                          key={m.snapshot.id}
                          style={{
                            padding: "8px",
                            background: "#FFFFFF",
                            border: "1px solid #E5E7EB",
                            borderRadius: "6px",
                            textAlign: "center",
                          }}
                        >
                          <div style={{ fontSize: "11px", color: "#6B7280", marginBottom: "4px" }}>{m.snapshot.date}</div>
                          <div style={{ fontSize: "14px", fontWeight: "600", color: "#111827" }}>€ {formatEur(m.snapshot.fireCapitalCents ?? 0)}</div>
                        </div>
                      ))}
                  </div>
                </div>

                {/* K_inv a K_cash */}
                <div style={analyticsCardStyle}>
                  <div style={analyticsLabelStyle}>K_INV (investície)</div>
                  <div style={{ fontSize: "20px", fontWeight: "700", color: "#2563EB", marginTop: "8px" }}>
                    € {formatEur(latestCompleteSnapshot?.investmentsCents ?? 0)}
                  </div>
                </div>
                <div style={analyticsCardStyle}>
                  <div style={analyticsLabelStyle}>K_CASH (hotovosť)</div>
                  <div style={{ fontSize: "20px", fontWeight: "700", color: "#059669", marginTop: "8px" }}>
                    € {formatEur(latestCompleteSnapshot?.cashCents ?? 0)}
                  </div>
                </div>

                {/* K_nem a K_total */}
                <div style={analyticsCardStyle}>
                  <div style={analyticsLabelStyle}>K_NEM (čistá hodnota investičných nehnuteľností)</div>
                  {latestHistoricalNem?.known ? (
                    <div style={{ fontSize: "20px", fontWeight: "700", color: "#F59E0B", marginTop: "8px" }}>
                      € {formatEur(latestHistoricalNem.valueCents)}
                    </div>
                  ) : (
                    <>
                      <div style={{ fontSize: "20px", fontWeight: "700", color: "#9CA3AF", marginTop: "8px" }}>
                        Neznáme
                      </div>
                      <div style={{ fontSize: "11px", color: "#9CA3AF", marginTop: "4px" }}>
                        Nedostatočné historické údaje na spoľahlivé určenie hodnoty.
                      </div>
                    </>
                  )}
                </div>
                <div style={analyticsCardStyle}>
                  <div style={analyticsLabelStyle}>K_TOTAL (celkový majetok)</div>
                  {latestCompleteSnapshot && latestHistoricalNem?.known && resolvedFireCapital(latestCompleteSnapshot).known ? (
                    <div style={{ fontSize: "20px", fontWeight: "700", color: "#8B5CF6", marginTop: "8px" }}>
                      € {formatEur(resolvedFireCapital(latestCompleteSnapshot).valueCents + latestHistoricalNem.valueCents)}
                    </div>
                  ) : latestCompleteSnapshot ? (
                    <div style={{ fontSize: "13px", color: "#6B7280", marginTop: "8px", fontStyle: "italic" }}>
                      Neúplné historické údaje – K_total nie je možné spoľahlivo určiť
                    </div>
                  ) : (
                    <div style={{ fontSize: "20px", fontWeight: "700", color: "#8B5CF6", marginTop: "8px" }}>
                      € {formatEur(0)}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Porovnanie snímkov */}
          {history.snapshots.length >= 2 && (
            <div style={sectionStyle}>
              <h3 style={{ margin: "0 0 16px 0", fontSize: "16px", color: "#111827" }}>Porovnanie medzi snímkami</h3>
              {history.snapshots.slice(0, -1).map((meta, idx) => {
                const nextSnapshot = history.snapshots[idx + 1];
                if (!nextSnapshot || !resolvedFireCapital(meta.snapshot).known || !resolvedFireCapital(nextSnapshot.snapshot).known) return null;

                const comparison = compareCapital(nextSnapshot.snapshot, meta.snapshot);
                const isPositive = comparison.kFireChange >= 0;
                const pct = percentageChange(comparison.kFireFrom, comparison.kFireTo);

                return (
                  <div
                    key={`${meta.snapshot.id}-${nextSnapshot.snapshot.id}`}
                    style={{
                      padding: "12px",
                      marginBottom: "8px",
                      background: isPositive ? "#F0FDF4" : "#FEF2F2",
                      border: isPositive ? "1px solid #DCFCE7" : "1px solid #FEE2E2",
                      borderRadius: "6px",
                      fontSize: "13px",
                    }}
                  >
                    <div style={{ fontWeight: "600", color: "#111827" }}>
                      {formatMonth(nextSnapshot.snapshot.date)} → {formatMonth(meta.snapshot.date)}
                    </div>
                    <div style={{ color: "#6B7280", fontSize: "12px", marginTop: "4px" }}>
                      K_FIRE: € {formatEur(comparison.kFireFrom)} → € {formatEur(comparison.kFireTo)}
                    </div>
                    <div style={{ marginTop: "4px", color: isPositive ? "#15803D" : "#991B1B" }}>
                      {isPositive ? "↑" : "↓"} € {formatEur(Math.abs(comparison.kFireChange))} {pct !== null ? `(${pct > 0 ? "+" : ""}${pct}%)` : "(bez predchádzajúcej hodnoty)"}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Posun finančného cieľa */}
          {history.snapshots.length >= 1 && (
            <div style={sectionStyle}>
              <h3 style={{ margin: "0 0 16px 0", fontSize: "16px", color: "#111827" }}>Posun finančného cieľa</h3>
              {data.personalGoals && data.personalGoals.length > 0 ? (
                <div style={{ padding: "12px", background: "#F0F9FF", borderRadius: "6px", borderLeft: "4px solid #2563EB", color: "#075985" }}>
                  <div style={{ fontSize: "13px" }}>
                    Shift analýza: Finančný cieľ sa posúva medzi prvým a posledným vyhodnotením. Pozri Finančné ciele.
                  </div>
                </div>
              ) : (
                <div style={{ padding: "12px", background: "#FFFBEB", borderRadius: "6px", color: "#78350F", fontSize: "13px" }}>
                  Posun cieľa je dostupný, keď máte zapísané finančné ciele. Dobrá správa: vaša História je pripravená na tento výpočet.
                </div>
              )}
            </div>
          )}

          {history.snapshots.length < 2 && (
            <div style={sectionStyle}>
              <p style={{ color: "#6B7280", margin: 0 }}>Potrebujeme aspoň 2 finančné snímky pre grafický vývoj K-hodnôt a podrobné porovnania. Zatiaľ máte {history.snapshots.length}.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
