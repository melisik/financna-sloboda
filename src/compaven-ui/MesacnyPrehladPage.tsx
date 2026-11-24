import { useMemo } from "react";
import type { AppData } from "../storage/types";
import type { Ctx } from "../domain/context";
import {
  buildHistoryView,
  compareCapital,
  monthlyIncomeExpense,
  resolvedFireCapital,
} from "../domain/historiaAnalytics";
import { fireProgress } from "../domain/progress";
import { evaluatedPropertyValue } from "../domain/evaluatedPropertyValue";
import { CSSProperties } from "react";

interface Props {
  ctx: Ctx;
  data: AppData;
  onNavigate?: (page: string) => void;
  onAddSnapshot?: () => void;
}

const eur = (cents: number) =>
  "€ " + (cents / 100).toLocaleString("sk-SK", { minimumFractionDigits: 0, maximumFractionDigits: 0 });

const fmtDate = (iso: string) =>
  new Date(iso + "T00:00:00Z").toLocaleDateString("sk-SK", { day: "numeric", month: "long", year: "numeric" });

const fmtMonth = (yyyyMM: string) => {
  const [y, m] = yyyyMM.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleString("sk-SK", { month: "long", year: "numeric" });
};

// Exported for testing. Converts monthIdx (year*12+month, month 1-12) to a Date.
const monthIdxToDate = (idx: number): Date => {
  const yr = Math.floor((idx - 1) / 12);
  const mo = (idx - 1) % 12; // 0-based month for Date constructor
  return new Date(yr, mo, 1);
};

export function cashflowWindowLabel(snapshotDate: string): { from: string; to: string; currentMonth: string } {
  const [y, m] = snapshotDate.split("-").map(Number);
  const endMonthIdx = y * 12 + m; // exclusive: this month is NOT included
  const fmt = (d: Date) => d.toLocaleString("sk-SK", { month: "long", year: "numeric" });
  return {
    from: fmt(monthIdxToDate(endMonthIdx - 12)),
    to: fmt(monthIdxToDate(endMonthIdx - 1)),
    currentMonth: fmt(new Date(y, m - 1, 1)),
  };
}

export function MesacnyPrehladPage({ ctx, data, onNavigate, onAddSnapshot }: Props) {
  const history = useMemo(
    () => buildHistoryView(data.snapshots ?? [], data.transactions ?? []),
    [data.snapshots, data.transactions],
  );

  const completeSnaps = history.snapshots.filter((m) => resolvedFireCapital(m.snapshot).known).map((m) => m.snapshot);
  const lastSnap = completeSnaps[0] ?? null;
  const prevSnap = completeSnaps[1] ?? null;

  const comparison = lastSnap && prevSnap ? compareCapital(prevSnap, lastSnap) : null;

  const monthlyData = useMemo(
    () => monthlyIncomeExpense(data.transactions ?? []),
    [data.transactions],
  );
  const recentMonths = [...monthlyData].reverse().slice(0, 6);

  const progressPercent =
    ctx.target !== null ? fireProgress(ctx.evaluated, ctx.target).percent : null;

  const prevProgressPercent = useMemo(() => {
    if (!prevSnap || ctx.target === null) return null;
    const prevNem = evaluatedPropertyValue(prevSnap).valueCents;
    return fireProgress(
      { inv: prevSnap.investmentsCents, cash: prevSnap.cashCents, nem: prevNem },
      ctx.target,
    ).percent;
  }, [prevSnap, ctx.target]);

  const kFire = ctx.K_FIRE / 100;
  const kNem = ctx.K_nem / 100;
  const kTotal = ctx.K_total / 100;
  const monthlyFlow = ctx.m / 100;
  // Kapitál pri poslednom vyhodnotení — konzistentný zdroj pre % pokroku (D-285)
  const evaluatedTotal = ctx.evaluated.inv + ctx.evaluated.cash + ctx.evaluated.nem;

  const cashflowWindow = lastSnap ? cashflowWindowLabel(lastSnap.date) : null;

  const hasTransactions = (data.transactions ?? []).length > 0;
  const hasSnapshot = !!lastSnap;

  // Actionable insights
  const today = new Date().toISOString().split("T")[0];
  const currentMonthStr = today.substring(0, 7);
  const hasSnapshotThisMonth = (data.snapshots ?? []).some(
    (s) => s.date.substring(0, 7) === currentMonthStr,
  );
  const hasTransactionsThisMonth = (data.transactions ?? []).some(
    (t) => t.date.substring(0, 7) === currentMonthStr,
  );
  const unclassifiedProperties = (data.properties ?? []).filter(
    (p) => !p.propertyPurpose || p.propertyPurpose === "unclassified",
  );

  const surface: CSSProperties = {
    background: "#FFFFFF",
    borderRadius: "12px",
    padding: "24px",
    border: "1px solid #E5E7EB",
    boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
    marginBottom: "24px",
  };
  const title: CSSProperties = {
    fontSize: "16px",
    fontWeight: "600",
    color: "#111827",
    margin: "0 0 20px 0",
    paddingBottom: "12px",
    borderBottom: "1px solid #E5E7EB",
  };
  const metaStyle: CSSProperties = { fontSize: "11px", color: "#9CA3AF", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "4px" };
  const bigNum: CSSProperties = { fontSize: "28px", fontWeight: "700", margin: "0 0 4px 0" };
  const sub: CSSProperties = { fontSize: "12px", color: "#6B7280", margin: 0 };

  return (
    <div style={{ padding: "32px", background: "#FAFBFC", minHeight: "100vh" }}>
      <h1 style={{ fontSize: "24px", color: "#111827", margin: "0 0 4px 0" }}>Mesačný finančný prehľad</h1>
      <p style={{ color: "#6B7280", fontSize: "14px", margin: "0 0 24px 0" }}>
        {lastSnap
          ? `Posledné vyhodnotenie: ${fmtDate(lastSnap.date)}`
          : "Zatiaľ bez vyhodnotenia — začnite zadaním nastavení a prvého vyhodnotenia."}
      </p>

      {/* ══════════════════════════════════════════════
          SEKCIA A: Aktuálna finančná situácia
      ══════════════════════════════════════════════ */}
      <div style={surface}>
        <h3 style={title}>A. Aktuálna finančná situácia</h3>
        {!hasSnapshot ? (
          <p style={{ color: "#6B7280" }}>Vytvorte prvé vyhodnotenie, aby sa zobrazili vaše finančné metriky.</p>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "16px" }}>
            <KpiCard label="K_FIRE" subtitle="Investície + hotovosť" value={kFire} color="#2563EB" />
            <KpiCard label="K_total" subtitle="K_FIRE + invest. neh. (bez vlastného bývania)" value={kTotal} color="#10B981" />
            {kNem > 0 && (
              <KpiCard label="K_nem" subtitle="Čistá hodn. invest. neh. (trhová − hypotéky)" value={kNem} color="#F59E0B" />
            )}
            {ctx.target !== null && (
              <KpiCard label="Cieľ FIRE" subtitle="Vypočítaný z výdavkov a miery výberu" value={ctx.target / 100} color="#8B5CF6" />
            )}
          </div>
        )}

        {hasSnapshot && progressPercent !== null && (
          <div style={{ marginTop: "20px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px", fontSize: "13px" }}>
              <span style={{ fontWeight: 600, color: "#111827" }}>Pokrok k FIRE: {progressPercent}%</span>
              {ctx.target !== null && (
                <span style={{ color: "#6B7280" }}>{eur(evaluatedTotal)} / {eur(ctx.target)}</span>
              )}
            </div>
            <div style={{ height: "8px", background: "#E5E7EB", borderRadius: "4px", overflow: "hidden" }}>
              <div
                style={{
                  height: "100%",
                  background: "linear-gradient(90deg, #2563EB, #10B981)",
                  width: `${Math.min(progressPercent, 100)}%`,
                  transition: "width 0.3s",
                }}
              />
            </div>
            {ctx.g?.kind === "months" && (
              <p style={{ fontSize: "12px", color: "#6B7280", marginTop: "8px" }}>
                Odhadovaný čas do FIRE:{" "}
                <strong style={{ color: "#111827" }}>
                  {Math.floor(ctx.g.months / 12)} rokov{" "}
                  {Math.round(ctx.g.months % 12)} mesiacov
                </strong>
              </p>
            )}
          </div>
        )}
      </div>

      {/* ══════════════════════════════════════════════
          SEKCIA B: Mesačná bilancia domácnosti
      ══════════════════════════════════════════════ */}
      <div style={surface}>
        <h3 style={title}>B. Mesačná bilancia domácnosti</h3>

        {/* Etapa E: Vysvetlenie cashflow okna */}
        <div style={{
          background: "#F0F9FF",
          border: "1px solid #BAE6FD",
          borderRadius: "8px",
          padding: "12px 16px",
          marginBottom: "20px",
          fontSize: "13px",
          color: "#075985",
        }}>
          <strong>Čo je mesačný peňažný tok (ctx.m)?</strong>
          {cashflowWindow ? (
            <p style={{ margin: "4px 0 0 0" }}>
              Priemer z 12 uzavretých mesiacov:{" "}
              <strong>{cashflowWindow.from} – {cashflowWindow.to}</strong>.{" "}
              Aktuálny mesiac (<strong>{cashflowWindow.currentMonth}</strong>) nie je zahrnutý —{" "}
              mesiac sa uzavrie na konci a zahrnie sa pri ďalšom vyhodnotení.
            </p>
          ) : (
            <p style={{ margin: "4px 0 0 0" }}>Vytvorte vyhodnotenie pre výpočet mesačného toku.</p>
          )}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "16px", marginBottom: "24px" }}>
          <div style={{ background: "#F9FAFB", borderRadius: "8px", padding: "16px" }}>
            <p style={metaStyle}>Priemerný mesačný tok</p>
            <p style={{ ...bigNum, color: monthlyFlow > 0 ? "#15803D" : monthlyFlow < 0 ? "#DC2626" : "#6B7280" }}>
              {monthlyFlow > 0 ? "+" : ""}{Math.round(monthlyFlow).toLocaleString("sk-SK")} €
            </p>
            <p style={sub}>
              {!lastSnap
                ? "Čaká sa na vyhodnotenie"
                : monthlyFlow === 0 && hasTransactions
                ? "Žiadne transakcie v sledovanom okne — pozri vysvetlenie vyššie"
                : "Príjmy − výdavky (12-mes. priemer)"}
            </p>
          </div>
          {hasTransactions && monthlyData.length > 0 && (
            <div style={{ background: "#F9FAFB", borderRadius: "8px", padding: "16px" }}>
              <p style={metaStyle}>Posledný zaznamenaný mesiac</p>
              {(() => {
                const last = [...monthlyData].at(-1);
                if (!last) return null;
                return (
                  <>
                    <p style={{ ...bigNum, color: last.netCents >= 0 ? "#15803D" : "#DC2626" }}>
                      {last.netCents >= 0 ? "+" : ""}{(last.netCents / 100).toLocaleString("sk-SK")} €
                    </p>
                    <p style={sub}>{fmtMonth(last.month)}: príjmy {eur(last.incomeCents)} − výdavky {eur(last.expenseCents)}</p>
                  </>
                );
              })()}
            </div>
          )}
        </div>

        {recentMonths.length > 0 ? (
          <div>
            <p style={{ fontSize: "13px", fontWeight: "600", color: "#6B7280", textTransform: "uppercase", marginBottom: "12px" }}>
              Posledné mesiace
            </p>
            <div style={{ overflow: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
                <thead>
                  <tr style={{ borderBottom: "2px solid #E5E7EB" }}>
                    <th style={{ textAlign: "left", padding: "8px 12px", color: "#6B7280", fontWeight: 600 }}>Mesiac</th>
                    <th style={{ textAlign: "right", padding: "8px 12px", color: "#6B7280", fontWeight: 600 }}>Príjmy</th>
                    <th style={{ textAlign: "right", padding: "8px 12px", color: "#6B7280", fontWeight: 600 }}>Výdavky</th>
                    <th style={{ textAlign: "right", padding: "8px 12px", color: "#6B7280", fontWeight: 600 }}>Saldo</th>
                  </tr>
                </thead>
                <tbody>
                  {recentMonths.map((m) => (
                    <tr key={m.month} style={{ borderBottom: "1px solid #F3F4F6" }}>
                      <td style={{ padding: "10px 12px", fontWeight: 600 }}>{fmtMonth(m.month)}</td>
                      <td style={{ padding: "10px 12px", textAlign: "right", color: "#15803D" }}>{eur(m.incomeCents)}</td>
                      <td style={{ padding: "10px 12px", textAlign: "right", color: "#DC2626" }}>{eur(m.expenseCents)}</td>
                      <td style={{ padding: "10px 12px", textAlign: "right", fontWeight: 600, color: m.netCents >= 0 ? "#15803D" : "#DC2626" }}>
                        {m.netCents >= 0 ? "+" : ""}{eur(m.netCents)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <p style={{ color: "#6B7280", fontSize: "13px" }}>
            Žiadne transakcie.{" "}
            <button onClick={() => onNavigate?.("income")} style={{ background: "none", border: "none", color: "#2563EB", cursor: "pointer", fontSize: "13px", padding: 0, fontWeight: 600 }}>
              Zaznamenajte príjmy a výdavky →
            </button>
          </p>
        )}
      </div>

      {/* ══════════════════════════════════════════════
          SEKCIA C: Vývoj kapitálu
      ══════════════════════════════════════════════ */}
      <div style={surface}>
        <h3 style={title}>C. Vývoj kapitálu od posledného vyhodnotenia</h3>
        {comparison ? (
          <div>
            <div style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
              gap: "16px",
              marginBottom: "16px",
            }}>
              <div style={{ background: "#F9FAFB", borderRadius: "8px", padding: "16px" }}>
                <p style={metaStyle}>Predchádzajúce vyhodnotenie</p>
                <p style={{ ...bigNum, color: "#6B7280", fontSize: "20px" }}>{eur(comparison.kFireFrom)}</p>
                <p style={sub}>K_FIRE · {fmtDate(prevSnap!.date)}</p>
              </div>
              <div style={{ background: "#F9FAFB", borderRadius: "8px", padding: "16px" }}>
                <p style={metaStyle}>Posledné vyhodnotenie</p>
                <p style={{ ...bigNum, color: "#111827", fontSize: "20px" }}>{eur(comparison.kFireTo)}</p>
                <p style={sub}>K_FIRE · {fmtDate(lastSnap!.date)}</p>
              </div>
              <div style={{
                background: comparison.kFireChange >= 0 ? "#F0FDF4" : "#FEF2F2",
                border: `1px solid ${comparison.kFireChange >= 0 ? "#DCFCE7" : "#FEE2E2"}`,
                borderRadius: "8px",
                padding: "16px",
              }}>
                <p style={metaStyle}>Zmena K_FIRE</p>
                <p style={{ ...bigNum, color: comparison.kFireChange >= 0 ? "#15803D" : "#DC2626" }}>
                  {comparison.kFireChange >= 0 ? "+" : ""}{eur(comparison.kFireChange)}
                </p>
                <p style={sub}>
                  {comparison.kFireChangePercent !== null ? `${comparison.kFireChangePercent >= 0 ? "+" : ""}${comparison.kFireChangePercent.toFixed(2)} %` : "(bez predchádzajúcej hodnoty)"}
                </p>
              </div>
            </div>
            {prevProgressPercent !== null && progressPercent !== null && (
              <div style={{ background: "#F9FAFB", borderRadius: "8px", padding: "16px" }}>
                <p style={metaStyle}>Zmena pokroku k FIRE</p>
                <p style={{ fontSize: "16px", fontWeight: "600", color: "#111827", margin: 0 }}>
                  {prevProgressPercent} % → {progressPercent} %{" "}
                  <span style={{ color: progressPercent > prevProgressPercent ? "#15803D" : "#DC2626" }}>
                    ({progressPercent - prevProgressPercent >= 0 ? "+" : ""}{(progressPercent - prevProgressPercent).toFixed(0)}  percentuálnych bodov)
                  </span>
                </p>
              </div>
            )}
          </div>
        ) : completeSnaps.length === 1 ? (
          <div style={{ color: "#6B7280", fontSize: "13px" }}>
            <p style={{ margin: "0 0 12px 0" }}>Prvé vyhodnotenie vytvorené. Vytvorte ďalšie — potom sa tu zobrazí porovnanie.</p>
            {onAddSnapshot && (
              <button
                onClick={onAddSnapshot}
                style={{ background: "#2563EB", color: "white", border: "none", borderRadius: "6px", padding: "10px 16px", fontSize: "13px", fontWeight: 600, cursor: "pointer" }}
              >
                Vytvoriť nové vyhodnotenie
              </button>
            )}
          </div>
        ) : (
          <p style={{ color: "#6B7280" }}>Zatiaľ bez vyhodnotení. Vytvorte prvé vyhodnotenie.</p>
        )}
      </div>

      {/* ══════════════════════════════════════════════
          SEKCIA D: FIRE pokrok
      ══════════════════════════════════════════════ */}
      <div style={surface}>
        <h3 style={title}>D. Pokrok k finančnej slobode</h3>
        {!hasSnapshot || progressPercent === null ? (
          <p style={{ color: "#6B7280" }}>
            Potrebné: nastavenia (ročné výdavky) a aspoň jedno vyhodnotenie.{" "}
            {!data.settings && (
              <button onClick={() => onNavigate?.("settings-form")} style={{ background: "none", border: "none", color: "#2563EB", cursor: "pointer", fontWeight: 600, fontSize: "13px", padding: 0 }}>
                Otvoriť nastavenia →
              </button>
            )}
          </p>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "16px" }}>
            <div style={{ background: "#F0F9FF", border: "1px solid #BAE6FD", borderRadius: "8px", padding: "20px", textAlign: "center" }}>
              <p style={{ fontSize: "42px", fontWeight: "700", color: "#2563EB", margin: "0 0 4px 0" }}>{progressPercent}%</p>
              <p style={{ fontSize: "12px", color: "#0369A1", margin: 0 }}>Pokrok k cieľu</p>
            </div>
            {ctx.target !== null && (
              <div style={{ background: "#F9FAFB", borderRadius: "8px", padding: "16px" }}>
                <p style={metaStyle}>Cieľ FIRE</p>
                <p style={{ ...bigNum, fontSize: "20px", color: "#111827" }}>{eur(ctx.target)}</p>
                <p style={sub}>Pri vyhodnotení: {eur(evaluatedTotal)}</p>
              </div>
            )}
            {ctx.g?.kind === "months" && (
              <div style={{ background: "#F9FAFB", borderRadius: "8px", padding: "16px" }}>
                <p style={metaStyle}>Čas do FIRE</p>
                <p style={{ ...bigNum, fontSize: "20px", color: "#111827" }}>
                  {Math.floor(ctx.g.months / 12)}r {Math.round(ctx.g.months % 12)}m
                </p>
                <p style={sub}>
                  Pri investovaní {eur(ctx.mInv)} / mes. a výnose{" "}
                  {(ctx.realReturn * 100).toFixed(1)} % r.r.
                </p>
              </div>
            )}
            {ctx.g?.kind === "unreachable" && (
              <div style={{ background: "#FFFBEB", border: "1px solid #FDE68A", borderRadius: "8px", padding: "16px" }}>
                <p style={metaStyle}>Čas do FIRE</p>
                <p style={{ fontSize: "16px", fontWeight: 600, color: "#92400E", margin: 0 }}>Nedosiahnuteľné</p>
                <p style={sub}>Zvýšte mesačné investovanie v Nastaveniach.</p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ══════════════════════════════════════════════
          SEKCIA E: Čo robiť ďalej (mesačný cyklus)
      ══════════════════════════════════════════════ */}
      <div style={surface}>
        <h3 style={title}>E. Čo robiť ďalej</h3>
        <p style={{ fontSize: "13px", color: "#6B7280", margin: "0 0 16px 0" }}>
          Mesačný cyklus: zaznamenajte transakcie → skontrolujte bilanciu → vytvorte vyhodnotenie → sledujte pokrok.
        </p>
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          <CycleItem
            done={hasTransactionsThisMonth}
            label="Zaznamenané transakcie za aktuálny mesiac"
            hint={!hasTransactionsThisMonth ? "Zapíšte príjmy a výdavky za tento mesiac" : undefined}
            onAction={!hasTransactionsThisMonth ? () => onNavigate?.("income") : undefined}
            actionLabel="Zaznamenať transakcie"
          />
          <CycleItem
            done={data.confirmations?.propertiesConfirmed === true}
            label="Nehnuteľnosti skontrolované a potvrdené"
            hint={data.confirmations?.propertiesConfirmed !== true ? "Pred vyhodnotením potvrďte zoznam nehnuteľností" : undefined}
            onAction={data.confirmations?.propertiesConfirmed !== true ? () => onNavigate?.("assets") : undefined}
            actionLabel="Skontrolovať nehnuteľnosti"
          />
          {unclassifiedProperties.length > 0 && (
            <CycleItem
              done={false}
              label={`${unclassifiedProperties.length} nezaradené nehnuteľnosti`}
              hint="Doplňte účel (vlastné bývanie / investičná) — ovplyvňuje K_nem"
              onAction={() => onNavigate?.("assets")}
              actionLabel="Klasifikovať nehnuteľnosti"
            />
          )}
          <CycleItem
            done={hasSnapshotThisMonth}
            label="Vyhodnotenie za aktuálny mesiac vytvorené"
            hint={!hasSnapshotThisMonth ? "Vytvorte mesačné vyhodnotenie s aktuálnym stavom investícií a hotovosti" : undefined}
            onAction={!hasSnapshotThisMonth && onAddSnapshot ? onAddSnapshot : undefined}
            actionLabel="Vytvoriť vyhodnotenie"
          />
          <CycleItem
            done={ctx.settings !== null && (ctx.settings?.expensesCents ?? 0) > 0}
            label="Nastavenia sú vyplnené (výdavky pre výpočet cieľa)"
            hint={!(ctx.settings !== null && (ctx.settings?.expensesCents ?? 0) > 0) ? "Zadajte ročné výdavky a plánované sporenie v Nastaveniach" : undefined}
            onAction={!(ctx.settings !== null && (ctx.settings?.expensesCents ?? 0) > 0) ? () => onNavigate?.("settings-form") : undefined}
            actionLabel="Otvoriť nastavenia"
          />
        </div>
      </div>
    </div>
  );
}

function KpiCard({ label, subtitle, value, color }: { label: string; subtitle: string; value: number; color: string }) {
  return (
    <div style={{ background: "#FFFFFF", borderRadius: "10px", padding: "16px", border: "1px solid #E5E7EB", boxShadow: "0 1px 3px rgba(0,0,0,0.06)" }}>
      <p style={{ fontSize: "11px", color: "#6B7280", textTransform: "uppercase", letterSpacing: "0.5px", margin: "0 0 8px 0", fontWeight: 600 }}>
        {label}
      </p>
      <p style={{ fontSize: "24px", fontWeight: "700", color, margin: "0 0 6px 0" }}>
        {value.toLocaleString("sk-SK", { minimumFractionDigits: 0, maximumFractionDigits: 0 })} €
      </p>
      <p style={{ fontSize: "11px", color: "#9CA3AF", margin: 0, lineHeight: 1.4 }}>{subtitle}</p>
    </div>
  );
}

function CycleItem({
  done,
  label,
  hint,
  onAction,
  actionLabel,
}: {
  done: boolean;
  label: string;
  hint?: string;
  onAction?: () => void;
  actionLabel?: string;
}) {
  return (
    <div style={{
      display: "flex",
      alignItems: "flex-start",
      gap: "12px",
      padding: "12px 16px",
      borderRadius: "8px",
      background: done ? "#F0FDF4" : "#FAFBFC",
      border: `1px solid ${done ? "#DCFCE7" : "#E5E7EB"}`,
    }}>
      <span style={{ fontSize: "18px", lineHeight: 1, marginTop: "2px" }}>{done ? "✅" : "⬜"}</span>
      <div style={{ flex: 1 }}>
        <p style={{ fontSize: "13px", fontWeight: 600, color: done ? "#15803D" : "#111827", margin: 0 }}>{label}</p>
        {hint && <p style={{ fontSize: "12px", color: "#6B7280", margin: "4px 0 0 0" }}>{hint}</p>}
      </div>
      {onAction && actionLabel && (
        <button
          onClick={onAction}
          style={{
            background: "#2563EB",
            color: "white",
            border: "none",
            borderRadius: "6px",
            padding: "6px 12px",
            fontSize: "12px",
            fontWeight: 600,
            cursor: "pointer",
            whiteSpace: "nowrap",
          }}
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
