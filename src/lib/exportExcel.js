// src/lib/exportExcel.js
// Generates a multi-sheet Excel (.xlsx) financial report using SheetJS

import * as XLSX from 'xlsx';
import {
  getBudgetCycle,
  isDateInCycle,
  ZERO_BASED_EXPENSES,
  SAVINGS_TARGET_CATEGORIES,
} from './utils';
import { toIdr, getStoredUsdRate } from './currency';

function formatDateIso(val) {
  if (!val) return '';
  const d = val?.toDate ? val.toDate() : new Date(val);
  return !isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : '';
}

function autoFitColumns(rows, minWidth = 12, maxWidth = 42) {
  if (!rows || rows.length === 0) return [];
  const colCount = Math.max(...rows.map((r) => r.length));
  const widths = [];
  for (let c = 0; c < colCount; c++) {
    let maxLen = minWidth;
    for (let r = 0; r < rows.length; r++) {
      const cell = rows[r]?.[c];
      const len = cell !== undefined && cell !== null ? String(cell).length : 0;
      if (len + 3 > maxLen) maxLen = len + 3;
    }
    widths.push({ wch: Math.min(maxLen, maxWidth) });
  }
  return widths;
}

function applyNumberFormat(ws, startRow, colIndices, numRows) {
  for (let r = startRow; r < startRow + numRows; r++) {
    for (const c of colIndices) {
      const addr = XLSX.utils.encode_cell({ r, c });
      if (ws[addr] && typeof ws[addr].v === 'number') {
        ws[addr].z = '#,##0';
      }
    }
  }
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

  // ── Compute Aggregates ──────────────────────────────────────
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
    .reduce((s, t) => s + (Number(t.amount) || 0), 0);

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
      } else if (tx.type === 'expense' || tx.type === 'savings') {
        cycleExpense += amt;
        const cat = tx.category || 'Other';
        cycleSpendingMap[cat] = (cycleSpendingMap[cat] || 0) + amt;
      }
    }
  });

  // ── SHEET 1: SUMMARY ────────────────────────────────────────
  const summaryRows = [
    ['ZERO LEDGER — FINANCIAL REPORT'],
    ['Generated For', displayName],
    ['Export Date', todayStr],
    ['Active Budget Cycle', cycle.label],
    ['USD / IDR Rate', usdRate],
    [],
    ['BALANCE SHEET OVERVIEW', 'Amount (IDR)'],
    ['Liquid Assets (Bank, E-Wallet, Cash)', liquidAssets],
    ['Investments', investments],
    ['Total Wallet Balance', totalBalance],
    ['Total Accumulated Savings', totalSavings],
    ['Active Receivables (Lent)', totalReceivables],
    ['Active Debts (Borrowed)', totalDebts],
    ['Estimated Net Worth', netWorth],
    [],
    ['CURRENT CYCLE CASHFLOW', 'Amount (IDR)'],
    ['Cycle Income', cycleIncome],
    ['Cycle Expenses & Savings', cycleExpense],
    ['Net Cycle Cashflow', cycleIncome - cycleExpense],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = autoFitColumns(summaryRows, 18, 40);
  applyNumberFormat(wsSummary, 4, [1], summaryRows.length - 4);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');

  // ── SHEET 2: WALLETS ────────────────────────────────────────
  const walletHeader = [
    'Wallet Name',
    'Type',
    'Currency',
    'Original Balance',
    'IDR Equivalent',
    'Crypto Holdings',
    'Primary',
  ];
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
  const walletSheetData = [walletHeader, ...walletRows];
  const wsWallets = XLSX.utils.aoa_to_sheet(walletSheetData);
  wsWallets['!cols'] = autoFitColumns(walletSheetData);
  applyNumberFormat(wsWallets, 1, [3, 4], walletRows.length);
  XLSX.utils.book_append_sheet(wb, wsWallets, 'Wallets');

  // ── SHEET 3: TRANSACTIONS ───────────────────────────────────
  const txHeader = [
    'Date',
    'Type',
    'Category',
    'Amount (IDR)',
    'Source Wallet',
    'Destination Wallet',
    'Note',
  ];
  const txRows = transactions.map((tx) => [
    formatDateIso(tx.date),
    tx.type || '-',
    tx.category || '-',
    Number(tx.amount) || 0,
    tx.walletName || '-',
    tx.toWalletName || '-',
    tx.note || '',
  ]);
  const txSheetData = [txHeader, ...txRows];
  const wsTx = XLSX.utils.aoa_to_sheet(txSheetData);
  wsTx['!cols'] = autoFitColumns(txSheetData);
  applyNumberFormat(wsTx, 1, [3], txRows.length);
  XLSX.utils.book_append_sheet(wb, wsTx, 'Transactions');

  // ── SHEET 4: BUDGET ─────────────────────────────────────────
  const budgetMap = {};
  budgets.forEach((b) => {
    budgetMap[b.category] = Number(b.limit) || 0;
  });
  const budgetHeader = [
    'Category',
    'Group',
    'Budget Limit (IDR)',
    'Spent in Cycle (IDR)',
    'Remaining (IDR)',
    'Usage (%)',
    'Status',
  ];
  const budgetRows = ZERO_BASED_EXPENSES.map((cat) => {
    const limit = budgetMap[cat.name] || 0;
    const spent = cycleSpendingMap[cat.name] || 0;
    const remaining = limit - spent;
    const pct = limit > 0 ? Math.round((spent / limit) * 100) : spent > 0 ? 100 : 0;
    const status =
      limit === 0
        ? 'Unset'
        : spent > limit
        ? 'Over Budget'
        : pct >= 80
        ? 'Near Limit'
        : 'On Track';
    return [cat.name, cat.group, limit, spent, remaining, `${pct}%`, status];
  });
  const budgetSheetData = [budgetHeader, ...budgetRows];
  const wsBudget = XLSX.utils.aoa_to_sheet(budgetSheetData);
  wsBudget['!cols'] = autoFitColumns(budgetSheetData);
  applyNumberFormat(wsBudget, 1, [2, 3, 4], budgetRows.length);
  XLSX.utils.book_append_sheet(wb, wsBudget, 'Budget');

  // ── SHEET 5: DEBTS & RECEIVABLES ────────────────────────────
  const debtHeader = [
    'Type',
    'Person / Contact',
    'Total Amount (IDR)',
    'Paid Amount (IDR)',
    'Remaining (IDR)',
    'Due Date',
    'Status',
    'Note',
  ];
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
  const debtSheetData = [debtHeader, ...debtRows];
  const wsDebts = XLSX.utils.aoa_to_sheet(debtSheetData);
  wsDebts['!cols'] = autoFitColumns(debtSheetData);
  applyNumberFormat(wsDebts, 1, [2, 3, 4], debtRows.length);
  XLSX.utils.book_append_sheet(wb, wsDebts, 'Debts & Receivables');

  const fileName = `Zero-Ledger-Financial-Report-${todayStr}.xlsx`;
  XLSX.writeFile(wb, fileName);
  return fileName;
}
