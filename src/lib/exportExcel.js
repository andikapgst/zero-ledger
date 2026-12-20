// src/lib/exportExcel.js
// Generates a styled multi-sheet Excel (.xlsx) financial report using xlsx-js-style

import XLSX from 'xlsx-js-style';
import {
  getBudgetCycle,
  isDateInCycle,
  ZERO_BASED_EXPENSES,
  SAVINGS_TARGET_CATEGORIES,
} from './utils';
import { toIdr, getStoredUsdRate } from './currency';

const BORDER_THIN = {
  top: { style: 'thin', color: { rgb: 'E2E8F0' } },
  bottom: { style: 'thin', color: { rgb: 'E2E8F0' } },
  left: { style: 'thin', color: { rgb: 'E2E8F0' } },
  right: { style: 'thin', color: { rgb: 'E2E8F0' } },
};

const STYLES = {
  title: {
    font: { bold: true, sz: 14, color: { rgb: '2DD4BF' } },
    fill: { fgColor: { rgb: '0F172A' } },
    alignment: { vertical: 'center', horizontal: 'left', indent: 1 },
  },
  sectionHeader: {
    font: { bold: true, sz: 11, color: { rgb: 'FFFFFF' } },
    fill: { fgColor: { rgb: '0D9488' } },
    alignment: { vertical: 'center', horizontal: 'left', indent: 1 },
    border: BORDER_THIN,
  },
  tableHeader: {
    font: { bold: true, sz: 10, color: { rgb: 'FFFFFF' } },
    fill: { fgColor: { rgb: '0F766E' } },
    alignment: { vertical: 'center', horizontal: 'center' },
    border: BORDER_THIN,
  },
  metaLabel: {
    font: { bold: true, sz: 10, color: { rgb: '475569' } },
    fill: { fgColor: { rgb: 'F1F5F9' } },
    alignment: { vertical: 'center', horizontal: 'left', indent: 1 },
    border: BORDER_THIN,
  },
  metaValue: {
    font: { sz: 10, color: { rgb: '0F172A' } },
    fill: { fgColor: { rgb: 'FFFFFF' } },
    alignment: { vertical: 'center', horizontal: 'left', indent: 1 },
    border: BORDER_THIN,
  },
  highlightRow: {
    font: { bold: true, sz: 10, color: { rgb: '0F172A' } },
    fill: { fgColor: { rgb: 'CCFBF1' } },
    alignment: { vertical: 'center' },
    border: BORDER_THIN,
  },
  badgeGreen: {
    font: { bold: true, sz: 10, color: { rgb: '047857' } },
    fill: { fgColor: { rgb: 'D1FAE5' } },
    alignment: { vertical: 'center', horizontal: 'center' },
    border: BORDER_THIN,
  },
  badgeAmber: {
    font: { bold: true, sz: 10, color: { rgb: 'B45309' } },
    fill: { fgColor: { rgb: 'FEF3C7' } },
    alignment: { vertical: 'center', horizontal: 'center' },
    border: BORDER_THIN,
  },
  badgeRed: {
    font: { bold: true, sz: 10, color: { rgb: 'B91C1C' } },
    fill: { fgColor: { rgb: 'FEE2E2' } },
    alignment: { vertical: 'center', horizontal: 'center' },
    border: BORDER_THIN,
  },
  badgeMuted: {
    font: { sz: 10, color: { rgb: '64748B' } },
    fill: { fgColor: { rgb: 'F1F5F9' } },
    alignment: { vertical: 'center', horizontal: 'center' },
    border: BORDER_THIN,
  },
};

function formatDateIso(val) {
  if (!val) return '';
  const d = val?.toDate ? val.toDate() : new Date(val);
  return !isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : '';
}

function autoFitColumns(rows, minWidth = 14, maxWidth = 42) {
  if (!rows || rows.length === 0) return [];
  const colCount = Math.max(...rows.map((r) => r.length));
  const widths = [];
  for (let c = 0; c < colCount; c++) {
    let maxLen = minWidth;
    for (let r = 0; r < rows.length; r++) {
      const cell = rows[r]?.[c];
      const len = cell !== undefined && cell !== null ? String(cell).length : 0;
      if (len + 4 > maxLen) maxLen = len + 4;
    }
    widths.push({ wch: Math.min(maxLen, maxWidth) });
  }
  return widths;
}

function styleTableSheet(ws, title, headers, rows, { currencyCols = [], statusCol = -1 } = {}) {
  const colCount = headers.length;
  ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: colCount - 1 } }];
  ws['!rows'] = [{ hpt: 30 }, { hpt: 24 }];

  // Title row (row 0)
  for (let c = 0; c < colCount; c++) {
    const addr = XLSX.utils.encode_cell({ r: 0, c });
    if (!ws[addr]) ws[addr] = { t: 's', v: '' };
    ws[addr].s = STYLES.title;
  }

  // Header row (row 1)
  for (let c = 0; c < colCount; c++) {
    const addr = XLSX.utils.encode_cell({ r: 1, c });
    if (ws[addr]) ws[addr].s = STYLES.tableHeader;
  }

  // Data rows (row 2+)
  for (let r = 0; r < rows.length; r++) {
    const rowIdx = r + 2;
    const isEven = r % 2 === 0;
    const bgRgb = isEven ? 'FFFFFF' : 'F8FAFC';

    for (let c = 0; c < colCount; c++) {
      const addr = XLSX.utils.encode_cell({ r: rowIdx, c });
      const cell = ws[addr];
      if (!cell) continue;

      const isCurrency = currencyCols.includes(c);
      if (isCurrency && typeof cell.v === 'number') {
        cell.z = '#,##0';
      }

      if (c === statusCol) {
        const val = String(cell.v || '');
        if (['On Track', 'Settled', 'Yes', 'income'].includes(val)) {
          cell.s = STYLES.badgeGreen;
          continue;
        }
        if (['Near Limit'].includes(val)) {
          cell.s = STYLES.badgeAmber;
          continue;
        }
        if (['Over Budget', 'Active', 'expense', 'Debt (Borrowed)'].includes(val)) {
          cell.s = STYLES.badgeRed;
          continue;
        }
        if (['Unset', 'No'].includes(val)) {
          cell.s = STYLES.badgeMuted;
          continue;
        }
      }

      cell.s = {
        font: { sz: 10, color: { rgb: '1E293B' } },
        fill: { fgColor: { rgb: bgRgb } },
        alignment: {
          vertical: 'center',
          horizontal: isCurrency ? 'right' : 'left',
        },
        border: BORDER_THIN,
      };
    }
  }

  ws['!cols'] = autoFitColumns([[title], headers, ...rows]);
}

export function exportFinancialReportExcel({
  displayName = 'User',
  wallets = [],
  transactions = [],
  budgets = [],
  debts = [],
}) {
  const wb = XLSX.utils.book_new();
  const usdRate = getStoredUsdRate();
  const cycle = getBudgetCycle(new Date());
  const todayStr = new Date().toISOString().slice(0, 10);

  let liquidAssets = 0;
  let investments = 0;
  wallets.forEach((w) => {
    const idr = toIdr(w.balance, w.currency, usdRate);
    if (w.type === 'investment') investments += idr;
    else liquidAssets += idr;
  });
  const totalBalance = liquidAssets + investments;

  const savingCategoryNames = new Set([
    ...SAVINGS_TARGET_CATEGORIES.map((c) => c.name),
    'Tabungan Nikah',
    'Tabungan Dika & Diana',
    'Simpanan Darurat',
    'Investasi Kripto',
  ]);
  const totalSavings = transactions
    .filter((t) => t.type === 'savings' || (t.type === 'expense' && savingCategoryNames.has(t.category)))
    .reduce((s, t) => {
      const amt = Number(t.amount) || 0;
      return s + (t.type === 'savings' && t.savingsAction === 'withdraw' ? -amt : amt);
    }, 0);

  let totalReceivables = 0;
  let totalDebts = 0;
  debts.forEach((d) => {
    const rem = Math.max(0, (Number(d.amount) || 0) - (Number(d.paidAmount) || 0));
    if (!d.isPaid && rem > 0) {
      if (d.type === 'receivable') totalReceivables += rem;
      else totalDebts += rem;
    }
  });
  const netWorth = totalBalance - totalDebts;

  let cycleIncome = 0;
  let cycleExpense = 0;
  const cycleSpendingMap = {};
  transactions.forEach((tx) => {
    if (isDateInCycle(tx.date, cycle)) {
      const amt = Number(tx.amount) || 0;
      if (tx.type === 'income') {
        cycleIncome += amt;
      } else if (tx.type === 'expense' || (tx.type === 'savings' && tx.savingsAction !== 'withdraw')) {
        cycleExpense += amt;
        const cat = tx.category || 'Other';
        cycleSpendingMap[cat] = (cycleSpendingMap[cat] || 0) + amt;
      }
    }
  });

  // ── SHEET 1: SUMMARY ────────────────────────────────────────
  const summaryRows = [
    ['ZERO LEDGER — FINANCIAL REPORT', ''],
    ['Generated For', displayName],
    ['Export Date', todayStr],
    ['Active Budget Cycle', cycle.label],
    ['USD / IDR Rate', usdRate],
    ['', ''],
    ['BALANCE SHEET OVERVIEW', 'Amount (IDR)'],
    ['Liquid Assets (Bank, E-Wallet, Cash)', liquidAssets],
    ['Investments', investments],
    ['Total Wallet Balance', totalBalance],
    ['Total Accumulated Savings', totalSavings],
    ['Active Receivables (Lent)', totalReceivables],
    ['Active Debts (Borrowed)', totalDebts],
    ['Estimated Net Worth', netWorth],
    ['', ''],
    ['CURRENT CYCLE CASHFLOW', 'Amount (IDR)'],
    ['Cycle Income', cycleIncome],
    ['Cycle Expenses & Savings', cycleExpense],
    ['Net Cycle Cashflow', cycleIncome - cycleExpense],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 1 } }];
  wsSummary['!rows'] = [{ hpt: 30 }];
  wsSummary['A1'].s = STYLES.title;
  wsSummary['B1'].s = STYLES.title;

  for (let r = 1; r <= 4; r++) {
    wsSummary[XLSX.utils.encode_cell({ r, c: 0 })].s = STYLES.metaLabel;
    const valCell = wsSummary[XLSX.utils.encode_cell({ r, c: 1 })];
    valCell.s = STYLES.metaValue;
    if (r === 4 && typeof valCell.v === 'number') valCell.z = '#,##0';
  }
  [6, 15].forEach((r) => {
    wsSummary[XLSX.utils.encode_cell({ r, c: 0 })].s = STYLES.sectionHeader;
    wsSummary[XLSX.utils.encode_cell({ r, c: 1 })].s = {
      ...STYLES.sectionHeader,
      alignment: { vertical: 'center', horizontal: 'right' },
    };
  });
  [7, 8, 9, 10, 11, 12, 13, 16, 17, 18].forEach((r, idx) => {
    const isHighlight = r === 9 || r === 13 || r === 18;
    const bg = isHighlight ? 'CCFBF1' : idx % 2 === 0 ? 'FFFFFF' : 'F8FAFC';
    const c0 = wsSummary[XLSX.utils.encode_cell({ r, c: 0 })];
    const c1 = wsSummary[XLSX.utils.encode_cell({ r, c: 1 })];
    c0.s = {
      font: { bold: isHighlight, sz: 10, color: { rgb: '0F172A' } },
      fill: { fgColor: { rgb: bg } },
      alignment: { vertical: 'center', horizontal: 'left', indent: 1 },
      border: BORDER_THIN,
    };
    c1.s = {
      font: { bold: isHighlight, sz: 10, color: { rgb: '0F172A' } },
      fill: { fgColor: { rgb: bg } },
      alignment: { vertical: 'center', horizontal: 'right' },
      border: BORDER_THIN,
    };
    c1.z = '#,##0';
  });
  wsSummary['!cols'] = [{ wch: 38 }, { wch: 22 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');

  // ── SHEET 2: WALLETS ────────────────────────────────────────
  const walletHeader = ['Wallet Name', 'Type', 'Currency', 'Original Balance', 'IDR Equivalent', 'Crypto Holdings', 'Primary'];
  const walletRows = wallets.map((w) => {
    const holdingsList =
      Array.isArray(w.holdings) && w.holdings.length > 0
        ? w.holdings
        : Number(w.coinAmount) > 0 && w.coinSymbol
        ? [{ symbol: w.coinSymbol, amount: w.coinAmount }]
        : [];
    const holdingsText = holdingsList.map((h) => `${h.amount} ${h.symbol}`).join(', ') || '-';
    return [
      w.name || '-',
      w.type || '-',
      w.currency || 'IDR',
      Number(w.balance) || 0,
      toIdr(w.balance, w.currency, usdRate),
      holdingsText,
      w.isDefault ? 'Yes' : 'No',
    ];
  });
  const wsWallets = XLSX.utils.aoa_to_sheet([['WALLETS & ASSETS'], walletHeader, ...walletRows]);
  styleTableSheet(wsWallets, 'WALLETS & ASSETS', walletHeader, walletRows, { currencyCols: [3, 4], statusCol: 6 });
  XLSX.utils.book_append_sheet(wb, wsWallets, 'Wallets');

  // ── SHEET 3: TRANSACTIONS ───────────────────────────────────
  const txHeader = ['Date', 'Type', 'Category', 'Amount (IDR)', 'Source Wallet', 'Destination Wallet', 'Note'];
  const txRows = transactions.map((tx) => [
    formatDateIso(tx.date),
    tx.type || '-',
    tx.category || '-',
    Number(tx.amount) || 0,
    tx.walletName || '-',
    tx.toWalletName || '-',
    tx.note || '',
  ]);
  const wsTx = XLSX.utils.aoa_to_sheet([['TRANSACTION HISTORY'], txHeader, ...txRows]);
  styleTableSheet(wsTx, 'TRANSACTION HISTORY', txHeader, txRows, { currencyCols: [3], statusCol: 1 });
  XLSX.utils.book_append_sheet(wb, wsTx, 'Transactions');

  // ── SHEET 4: BUDGET ─────────────────────────────────────────
  const budgetMap = {};
  budgets.forEach((b) => {
    budgetMap[b.category] = Number(b.limit) || 0;
  });
  const budgetHeader = ['Category', 'Group', 'Budget Limit (IDR)', 'Spent in Cycle (IDR)', 'Remaining (IDR)', 'Usage (%)', 'Status'];
  const budgetRows = ZERO_BASED_EXPENSES.map((cat) => {
    const limit = budgetMap[cat.name] || 0;
    const spent = cycleSpendingMap[cat.name] || 0;
    const remaining = limit - spent;
    const pct = limit > 0 ? Math.round((spent / limit) * 100) : spent > 0 ? 100 : 0;
    const status = limit === 0 ? 'Unset' : spent > limit ? 'Over Budget' : pct >= 80 ? 'Near Limit' : 'On Track';
    return [cat.name, cat.group, limit, spent, remaining, `${pct}%`, status];
  });
  const wsBudget = XLSX.utils.aoa_to_sheet([['PAYDAY CYCLE BUDGET'], budgetHeader, ...budgetRows]);
  styleTableSheet(wsBudget, 'PAYDAY CYCLE BUDGET', budgetHeader, budgetRows, { currencyCols: [2, 3, 4], statusCol: 6 });
  XLSX.utils.book_append_sheet(wb, wsBudget, 'Budget');

  // ── SHEET 5: DEBTS & RECEIVABLES ────────────────────────────
  const debtHeader = ['Type', 'Person / Contact', 'Total Amount (IDR)', 'Paid Amount (IDR)', 'Remaining (IDR)', 'Due Date', 'Status', 'Note'];
  const debtRows = debts.map((d) => {
    const total = Number(d.amount) || 0;
    const paid = Number(d.paidAmount) || 0;
    const remaining = Math.max(0, total - paid);
    const isSettled = Boolean(d.isPaid) || remaining === 0;
    return [
      d.type === 'receivable' ? 'Receivable (Lent)' : 'Debt (Borrowed)',
      d.person || '-',
      total,
      paid,
      remaining,
      formatDateIso(d.dueDate) || '-',
      isSettled ? 'Settled' : 'Active',
      d.note || '',
    ];
  });
  const wsDebts = XLSX.utils.aoa_to_sheet([['DEBTS & RECEIVABLES'], debtHeader, ...debtRows]);
  styleTableSheet(wsDebts, 'DEBTS & RECEIVABLES', debtHeader, debtRows, { currencyCols: [2, 3, 4], statusCol: 6 });
  XLSX.utils.book_append_sheet(wb, wsDebts, 'Debts & Receivables');

  const fileName = `Zero-Ledger-Financial-Report-${todayStr}.xlsx`;
  XLSX.writeFile(wb, fileName);
  return fileName;
}
