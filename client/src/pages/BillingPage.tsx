import React, { useState, useEffect, useMemo } from 'react';
import { getInvoicesApi, processPaymentApi } from '../services/api';
import { Invoice } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import {
  CreditCard,
  Printer,
  CheckCircle2,
  DollarSign,
  Calendar,
  TrendingUp,
  Wallet,
  Clock,
  ShieldCheck,
  Lock,
  FileText,
  AlertCircle,
  RefreshCw,
  Search,
  CheckCircle,
  Building2,
  Receipt,
  UserCheck
} from 'lucide-react';

interface DailyCloseoutRecord {
  closeoutId: string;
  date: string;
  shift: 'Morning' | 'Afternoon' | 'Night' | 'Full Day';
  cashierName: string;
  openingFloat: number;
  totalCashCollected: number;
  expectedDrawerCash: number;
  actualCashCounted: number;
  variance: number;
  totalDailyRevenue: number;
  totalInvoicesCount: number;
  departmentBreakdown: Record<string, number>;
  paymentMethodBreakdown: Record<string, number>;
  timestamp: string;
  notes: string;
}

export const BillingPage: React.FC = () => {
  const { user } = useAuth();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [loading, setLoading] = useState(true);

  // Date Filter State (Defaults to Today in YYYY-MM-DD)
  const todayStr = new Date().toISOString().split('T')[0];
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [dateRangeMode, setDateRangeMode] = useState<'today' | 'custom' | 'all'>('today');

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'UNPAID' | 'PAID' | 'PARTIAL'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  // Active Tab: Invoices Desk vs Daily Shift Closeout Register
  const [viewTab, setViewTab] = useState<'checkout' | 'daily_closeout' | 'closeout_history'>('checkout');

  // Payment Form State
  const [paymentMethod, setPaymentMethod] = useState<'Cash' | 'Card' | 'Bank Transfer' | 'Mobile Payment' | 'Insurance'>('Cash');
  const [payAmount, setPayAmount] = useState<number>(0);
  const [showReceiptModal, setShowReceiptModal] = useState(false);

  // Daily Shift Closeout Form State
  const [shiftType, setShiftType] = useState<'Morning' | 'Afternoon' | 'Night' | 'Full Day'>('Full Day');
  const [openingFloat, setOpeningFloat] = useState<number>(1000);
  const [actualCashCounted, setActualCashCounted] = useState<number>(0);
  const [closeoutNotes, setCloseoutNotes] = useState<string>('');
  const [savedCloseouts, setSavedCloseouts] = useState<DailyCloseoutRecord[]>(() => {
    const saved = localStorage.getItem('medicare_daily_closeouts');
    return saved ? JSON.parse(saved) : [];
  });
  const [selectedCloseoutReport, setSelectedCloseoutReport] = useState<DailyCloseoutRecord | null>(null);
  const [showCloseoutModal, setShowCloseoutModal] = useState(false);

  const fetchInvoices = async () => {
    try {
      setLoading(true);
      const res = await getInvoicesApi();
      setInvoices(res.data);
      if (res.data.length > 0 && !selectedInvoice) {
        selectInvoice(res.data[0]);
      }
    } catch (err) {
      console.error('Fetch invoices error:', err);
    } finally {
      setLoading(false);
    }
  };

  const selectInvoice = (inv: Invoice) => {
    setSelectedInvoice(inv);
    setPayAmount(Math.max(0, inv.patientAmount - (inv.paidAmount || 0)));
  };

  useEffect(() => {
    fetchInvoices();
  }, []);

  // Filter invoices for the chosen date / range
  const filteredInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      // Date filter
      if (dateRangeMode === 'today') {
        const invDate = new Date(inv.createdAt).toISOString().split('T')[0];
        const paidDate = inv.paidAt ? new Date(inv.paidAt).toISOString().split('T')[0] : null;
        if (invDate !== todayStr && paidDate !== todayStr) return false;
      } else if (dateRangeMode === 'custom' && selectedDate) {
        const invDate = new Date(inv.createdAt).toISOString().split('T')[0];
        const paidDate = inv.paidAt ? new Date(inv.paidAt).toISOString().split('T')[0] : null;
        if (invDate !== selectedDate && paidDate !== selectedDate) return false;
      }

      // Status filter
      if (statusFilter !== 'ALL' && inv.paymentStatus !== statusFilter) {
        return false;
      }

      // Category filter
      if (categoryFilter !== 'ALL') {
        const hasCategory = inv.items.some(
          (item) => item.category?.toLowerCase() === categoryFilter.toLowerCase()
        );
        if (!hasCategory) return false;
      }

      // Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = inv.patientName.toLowerCase().includes(q);
        const matchesId = inv.invoiceId.toLowerCase().includes(q);
        const matchesVisit = (inv.visitId || '').toLowerCase().includes(q);
        if (!matchesName && !matchesId && !matchesVisit) return false;
      }

      return true;
    });
  }, [invoices, dateRangeMode, selectedDate, todayStr, statusFilter, categoryFilter, searchQuery]);

  // DAILY FINANCIAL CALCULATIONS (For the Selected Date or Mode)
  const dailyFinancials = useMemo(() => {
    const relevantInvoices = invoices.filter((inv) => {
      if (dateRangeMode === 'today') {
        const invDate = new Date(inv.createdAt).toISOString().split('T')[0];
        const paidDate = inv.paidAt ? new Date(inv.paidAt).toISOString().split('T')[0] : null;
        return invDate === todayStr || paidDate === todayStr;
      } else if (dateRangeMode === 'custom' && selectedDate) {
        const invDate = new Date(inv.createdAt).toISOString().split('T')[0];
        const paidDate = inv.paidAt ? new Date(inv.paidAt).toISOString().split('T')[0] : null;
        return invDate === selectedDate || paidDate === selectedDate;
      }
      return true;
    });

    let totalBilled = 0;
    let totalCollected = 0;
    let totalPending = 0;
    let totalInsuranceCovered = 0;
    let paidCount = 0;
    let unpaidCount = 0;

    const departmentRevenue: Record<string, number> = {
      Registration: 0,
      Consultation: 0,
      Laboratory: 0,
      Radiology: 0,
      Pharmacy: 0,
      Inpatient: 0,
      Other: 0
    };

    const paymentMethodTotals: Record<string, number> = {
      Cash: 0,
      'Mobile Payment': 0,
      Card: 0,
      'Bank Transfer': 0,
      Insurance: 0
    };

    relevantInvoices.forEach((inv) => {
      totalBilled += inv.patientAmount || 0;
      totalCollected += inv.paidAmount || 0;
      totalInsuranceCovered += inv.insuranceAmount || 0;
      const balance = Math.max(0, (inv.patientAmount || 0) - (inv.paidAmount || 0));
      totalPending += balance;

      if (inv.paymentStatus === 'PAID') {
        paidCount++;
      } else {
        unpaidCount++;
      }

      // Track Payment Method
      if (inv.paymentMethod && inv.paidAmount) {
        if (paymentMethodTotals[inv.paymentMethod] !== undefined) {
          paymentMethodTotals[inv.paymentMethod] += inv.paidAmount;
        } else {
          paymentMethodTotals[inv.paymentMethod] = (paymentMethodTotals[inv.paymentMethod] || 0) + inv.paidAmount;
        }
      }

      // Track Category / Department Revenue
      inv.items.forEach((item) => {
        const cat = item.category || 'Other';
        const price = item.totalPrice || (item as any).price || 0;
        if (departmentRevenue[cat] !== undefined) {
          departmentRevenue[cat] += price;
        } else {
          departmentRevenue.Other += price;
        }
      });
    });

    const totalCashCollected = paymentMethodTotals['Cash'] || 0;
    const expectedDrawerCash = openingFloat + totalCashCollected;
    const variance = actualCashCounted > 0 ? actualCashCounted - expectedDrawerCash : 0;

    return {
      totalBilled,
      totalCollected,
      totalPending,
      totalInsuranceCovered,
      totalInvoices: relevantInvoices.length,
      paidCount,
      unpaidCount,
      departmentRevenue,
      paymentMethodTotals,
      totalCashCollected,
      expectedDrawerCash,
      variance
    };
  }, [invoices, dateRangeMode, selectedDate, todayStr, openingFloat, actualCashCounted]);

  // Set default actual cash counted when opening drawer
  useEffect(() => {
    if (actualCashCounted === 0 && dailyFinancials.expectedDrawerCash > 0) {
      setActualCashCounted(dailyFinancials.expectedDrawerCash);
    }
  }, [dailyFinancials.expectedDrawerCash]);

  const handleProcessPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInvoice) return;

    try {
      const res = await processPaymentApi(selectedInvoice.invoiceId, {
        paymentMethod,
        paidAmount: payAmount
      });

      setSelectedInvoice(res.data);
      fetchInvoices();
      setShowReceiptModal(true);
    } catch (err) {
      console.error('Payment error:', err);
    }
  };

  // Record Daily Shift Closeout Register
  const handleRecordDailyCloseout = () => {
    const year = new Date().getFullYear();
    const newRecord: DailyCloseoutRecord = {
      closeoutId: `CLS-${year}-${String(savedCloseouts.length + 101).padStart(4, '0')}`,
      date: dateRangeMode === 'today' ? todayStr : selectedDate,
      shift: shiftType,
      cashierName: user?.name || 'Chief Cashier',
      openingFloat,
      totalCashCollected: dailyFinancials.totalCashCollected,
      expectedDrawerCash: dailyFinancials.expectedDrawerCash,
      actualCashCounted,
      variance: dailyFinancials.variance,
      totalDailyRevenue: dailyFinancials.totalCollected,
      totalInvoicesCount: dailyFinancials.totalInvoices,
      departmentBreakdown: dailyFinancials.departmentRevenue,
      paymentMethodBreakdown: dailyFinancials.paymentMethodTotals,
      timestamp: new Date().toISOString(),
      notes: closeoutNotes || 'End-of-day register closed and verified.'
    };

    const updated = [newRecord, ...savedCloseouts];
    setSavedCloseouts(updated);
    localStorage.setItem('medicare_daily_closeouts', JSON.stringify(updated));
    setSelectedCloseoutReport(newRecord);
    setShowCloseoutModal(true);
  };

  return (
    <div className="p-6 space-y-6">
      {/* Top Header */}
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-border-gray flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-deep-navy flex items-center gap-2">
            <CreditCard className="w-7 h-7 text-emerald-600" />
            <span>Central Cashier & Daily Billing Settlement</span>
          </h1>
          <p className="text-xs text-muted-navy mt-1">
            Calculate daily revenue, settle patient department invoices, monitor cash drawer, and record official daily shift closeout statements.
          </p>
        </div>

        {/* Date Selector & Mode Switcher */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-soft-gray p-1 rounded-xl border border-border-gray">
            <button
              onClick={() => setDateRangeMode('today')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                dateRangeMode === 'today'
                  ? 'bg-deep-navy text-soft-aqua shadow-sm'
                  : 'text-deep-navy hover:bg-white/60'
              }`}
            >
              Today's Register
            </button>
            <button
              onClick={() => setDateRangeMode('custom')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                dateRangeMode === 'custom'
                  ? 'bg-deep-navy text-soft-aqua shadow-sm'
                  : 'text-deep-navy hover:bg-white/60'
              }`}
            >
              Select Day
            </button>
            <button
              onClick={() => setDateRangeMode('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                dateRangeMode === 'all'
                  ? 'bg-deep-navy text-soft-aqua shadow-sm'
                  : 'text-deep-navy hover:bg-white/60'
              }`}
            >
              All Records
            </button>
          </div>

          {dateRangeMode === 'custom' && (
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-3 py-1.5 bg-white border border-border-gray rounded-xl text-xs font-bold text-deep-navy outline-none"
            />
          )}

          <button
            onClick={fetchInvoices}
            className="p-2 bg-soft-gray hover:bg-gray-200 text-deep-navy rounded-xl border border-border-gray transition-all"
            title="Refresh Invoices"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* DAILY FINANCIAL SUMMARY KPI CARDS (Calculates full bill for the day) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total Collected Revenue Today */}
        <div className="bg-gradient-to-br from-emerald-600 to-teal-700 p-5 rounded-2xl text-white shadow-md space-y-2">
          <div className="flex justify-between items-center opacity-90 text-xs font-semibold uppercase tracking-wider">
            <span>Collected Revenue</span>
            <DollarSign className="w-4 h-4 text-emerald-200" />
          </div>
          <div className="text-2xl font-extrabold">{dailyFinancials.totalCollected.toLocaleString()} ETB</div>
          <div className="text-[11px] text-emerald-100 flex justify-between">
            <span>{dailyFinancials.paidCount} Fully Settled Invoices</span>
            <span className="font-mono">Cash: {dailyFinancials.totalCashCollected} ETB</span>
          </div>
        </div>

        {/* Card 2: Total Invoiced / Billed Amount */}
        <div className="bg-white p-5 rounded-2xl border border-border-gray shadow-sm space-y-2">
          <div className="flex justify-between items-center text-xs font-bold text-deep-navy uppercase tracking-wider">
            <span>Total Invoiced</span>
            <Receipt className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-extrabold text-deep-navy">{dailyFinancials.totalBilled.toLocaleString()} ETB</div>
          <div className="text-[11px] text-muted-navy flex justify-between">
            <span>{dailyFinancials.totalInvoices} Invoices Generated</span>
            <span>Ins: {dailyFinancials.totalInsuranceCovered} ETB</span>
          </div>
        </div>

        {/* Card 3: Pending / Uncollected Balance */}
        <div className="bg-white p-5 rounded-2xl border border-border-gray shadow-sm space-y-2">
          <div className="flex justify-between items-center text-xs font-bold text-amber-700 uppercase tracking-wider">
            <span>Pending Receivables</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-extrabold text-amber-600">{dailyFinancials.totalPending.toLocaleString()} ETB</div>
          <div className="text-[11px] text-muted-navy flex justify-between">
            <span>{dailyFinancials.unpaidCount} Pending Payments</span>
            <span className="text-amber-700 font-semibold">Unsettled</span>
          </div>
        </div>

        {/* Card 4: Drawer Balance & Closeout Status */}
        <div className="bg-white p-5 rounded-2xl border border-border-gray shadow-sm space-y-2">
          <div className="flex justify-between items-center text-xs font-bold text-purple-900 uppercase tracking-wider">
            <span>Expected Cash Drawer</span>
            <Wallet className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-2xl font-extrabold text-purple-950">{dailyFinancials.expectedDrawerCash.toLocaleString()} ETB</div>
          <div className="text-[11px] text-muted-navy flex justify-between">
            <span>Float: {openingFloat} ETB</span>
            <span className="text-purple-700 font-bold">Shift: {shiftType}</span>
          </div>
        </div>
      </div>

      {/* DEPARTMENT REVENUE & PAYMENT METHODS BREAKDOWN BARS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Department Revenue Breakdown */}
        <div className="bg-white p-5 rounded-2xl border border-border-gray shadow-sm space-y-3">
          <h3 className="text-xs font-bold text-deep-navy uppercase tracking-wider flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <Building2 className="w-4 h-4 text-deep-navy" />
              <span>Department Revenue Breakdown ({dateRangeMode === 'today' ? 'Today' : selectedDate})</span>
            </span>
            <span className="text-[11px] text-muted-navy font-mono">
              Total: {Object.values(dailyFinancials.departmentRevenue).reduce((a, b) => a + b, 0)} ETB
            </span>
          </h3>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
            {[
              { name: 'Registration & Card', key: 'Registration', icon: '📋', color: 'bg-blue-50 text-blue-900 border-blue-200' },
              { name: 'Doctor Consultation', key: 'Consultation', icon: '🩺', color: 'bg-indigo-50 text-indigo-900 border-indigo-200' },
              { name: 'Laboratory Tests', key: 'Laboratory', icon: '🔬', color: 'bg-purple-50 text-purple-900 border-purple-200' },
              { name: 'Radiology Imaging', key: 'Radiology', icon: '🩻', color: 'bg-cyan-50 text-cyan-900 border-cyan-200' },
              { name: 'Pharmacy Meds', key: 'Pharmacy', icon: '💊', color: 'bg-emerald-50 text-emerald-900 border-emerald-200' },
              { name: 'Inpatient / Ward', key: 'Inpatient', icon: '🏥', color: 'bg-amber-50 text-amber-900 border-amber-200' }
            ].map((dept) => {
              const amount = dailyFinancials.departmentRevenue[dept.key] || 0;
              return (
                <div key={dept.key} className={`p-3 rounded-xl border ${dept.color} space-y-1`}>
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span>{dept.icon} {dept.name}</span>
                  </div>
                  <div className="text-sm font-extrabold">{amount.toLocaleString()} ETB</div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Payment Channels Breakdown */}
        <div className="bg-white p-5 rounded-2xl border border-border-gray shadow-sm space-y-3">
          <h3 className="text-xs font-bold text-deep-navy uppercase tracking-wider flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-emerald-600" />
              <span>Collections by Payment Channel ({dateRangeMode === 'today' ? 'Today' : selectedDate})</span>
            </span>
            <span className="text-[11px] text-muted-navy font-mono">
              Collected: {dailyFinancials.totalCollected} ETB
            </span>
          </h3>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
            {[
              { name: 'Cash Register', key: 'Cash', icon: '💵', color: 'bg-emerald-50 text-emerald-900 border-emerald-200' },
              { name: 'Telebirr / Mobile', key: 'Mobile Payment', icon: '📱', color: 'bg-blue-50 text-blue-900 border-blue-200' },
              { name: 'CBE / Transfer', key: 'Bank Transfer', icon: '🏛️', color: 'bg-purple-50 text-purple-900 border-purple-200' },
              { name: 'Debit Card / POS', key: 'Card', icon: '💳', color: 'bg-slate-50 text-slate-900 border-slate-200' },
              { name: 'Direct Insurance', key: 'Insurance', icon: '🛡️', color: 'bg-teal-50 text-teal-900 border-teal-200' }
            ].map((pm) => {
              const amount = dailyFinancials.paymentMethodTotals[pm.key] || 0;
              return (
                <div key={pm.key} className={`p-3 rounded-xl border ${pm.color} space-y-1`}>
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span>{pm.icon} {pm.name}</span>
                  </div>
                  <div className="text-sm font-extrabold">{amount.toLocaleString()} ETB</div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* VIEW TABS BAR: Patient Invoices vs Daily Shift Closeout */}
      <div className="flex border-b border-border-gray bg-white rounded-t-2xl px-4 pt-3 gap-2">
        <button
          onClick={() => setViewTab('checkout')}
          className={`px-4 py-2.5 text-xs font-bold rounded-t-xl transition-all flex items-center gap-2 border-b-2 ${
            viewTab === 'checkout'
              ? 'border-emerald-600 text-emerald-800 bg-emerald-50/50'
              : 'border-transparent text-muted-navy hover:text-deep-navy'
          }`}
        >
          <Receipt className="w-4 h-4" />
          <span>Patient Invoices & Payment Checkout</span>
          <span className="bg-slate-100 text-deep-navy text-[10px] px-2 py-0.5 rounded-full font-extrabold">
            {filteredInvoices.length}
          </span>
        </button>

        <button
          onClick={() => setViewTab('daily_closeout')}
          className={`px-4 py-2.5 text-xs font-bold rounded-t-xl transition-all flex items-center gap-2 border-b-2 ${
            viewTab === 'daily_closeout'
              ? 'border-purple-600 text-purple-900 bg-purple-50/50'
              : 'border-transparent text-muted-navy hover:text-deep-navy'
          }`}
        >
          <Lock className="w-4 h-4 text-purple-700" />
          <span>Daily Cashier Closeout & Drawer Reconciliation</span>
        </button>

        <button
          onClick={() => setViewTab('closeout_history')}
          className={`px-4 py-2.5 text-xs font-bold rounded-t-xl transition-all flex items-center gap-2 border-b-2 ${
            viewTab === 'closeout_history'
              ? 'border-blue-600 text-blue-900 bg-blue-50/50'
              : 'border-transparent text-muted-navy hover:text-deep-navy'
          }`}
        >
          <FileText className="w-4 h-4 text-blue-700" />
          <span>Saved Daily Closeout Records ({savedCloseouts.length})</span>
        </button>
      </div>

      {/* TAB CONTENT 1: PATIENT INVOICES & CHECKOUT */}
      {viewTab === 'checkout' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: Invoices List with Search & Filters */}
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-border-gray space-y-4">
            {/* Search and Filters */}
            <div className="space-y-2">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-2.5 text-muted-navy" />
                <input
                  type="text"
                  placeholder="Search patient, invoice, or visit ID..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-soft-gray border border-border-gray rounded-xl text-xs outline-none text-deep-navy font-medium"
                />
              </div>

              {/* Status Filter Chips */}
              <div className="flex gap-1.5 overflow-x-auto pb-1 text-[11px]">
                {(['ALL', 'UNPAID', 'PAID', 'PARTIAL'] as const).map((st) => (
                  <button
                    key={st}
                    onClick={() => setStatusFilter(st)}
                    className={`px-2.5 py-1 rounded-lg font-bold transition-all ${
                      statusFilter === st
                        ? 'bg-deep-navy text-white shadow-sm'
                        : 'bg-soft-gray text-muted-navy hover:bg-gray-200'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {/* Invoices List */}
            <div className="space-y-2.5 max-h-[550px] overflow-y-auto pr-1">
              {filteredInvoices.length === 0 ? (
                <div className="text-center py-12 text-xs text-muted-navy space-y-2">
                  <Receipt className="w-8 h-8 mx-auto text-gray-300" />
                  <p>No invoices match the chosen filters.</p>
                </div>
              ) : (
                filteredInvoices.map((inv) => {
                  const isSelected = selectedInvoice?.invoiceId === inv.invoiceId;
                  const balance = Math.max(0, (inv.patientAmount || 0) - (inv.paidAmount || 0));
                  return (
                    <div
                      key={inv.invoiceId}
                      onClick={() => selectInvoice(inv)}
                      className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
                        isSelected
                          ? 'border-emerald-600 bg-emerald-50/40 shadow-sm'
                          : 'border-border-gray bg-white hover:bg-soft-gray/60'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-bold text-deep-navy">{inv.invoiceId}</span>
                        <StatusBadge status={inv.paymentStatus} />
                      </div>
                      <p className="font-bold text-xs text-deep-navy mt-1.5">{inv.patientName}</p>
                      <div className="flex justify-between items-center mt-2 pt-1.5 border-t border-border-gray/60 text-[11px]">
                        <span className="text-muted-navy">{new Date(inv.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        <span className="font-bold text-deep-navy">
                          {inv.paymentStatus === 'PAID' ? (
                            <span className="text-emerald-700 font-extrabold">{inv.paidAmount} ETB Paid</span>
                          ) : (
                            <span className="text-amber-700 font-extrabold">{balance} ETB Due</span>
                          )}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Column: Active Invoice Checkout & Item Breakdown */}
          <div className="lg:col-span-2">
            {selectedInvoice ? (
              <div className="bg-white rounded-2xl p-6 shadow-sm border border-border-gray space-y-6">
                {/* Header Banner */}
                <div className="p-4 bg-soft-gray rounded-xl border border-border-gray flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-deep-navy bg-white px-2 py-0.5 rounded border">
                        {selectedInvoice.invoiceId}
                      </span>
                      <StatusBadge status={selectedInvoice.paymentStatus} />
                    </div>
                    <h2 className="text-lg font-bold text-deep-navy mt-1">{selectedInvoice.patientName}</h2>
                    <p className="text-xs text-muted-navy">Visit Reference: {selectedInvoice.visitId} • Patient ID: {selectedInvoice.patientId}</p>
                  </div>

                  {selectedInvoice.receiptId && (
                    <button
                      onClick={() => setShowReceiptModal(true)}
                      className="px-4 py-2 bg-emerald-600 text-white text-xs font-bold rounded-xl hover:bg-emerald-700 flex items-center gap-1.5 transition-all shadow-sm"
                    >
                      <Printer className="w-4 h-4" />
                      <span>Print Official Receipt</span>
                    </button>
                  )}
                </div>

                {/* Itemized Services Breakdown Table */}
                <div>
                  <h3 className="text-xs font-bold text-deep-navy uppercase tracking-wider mb-2">Itemized Services Breakdown</h3>
                  <table className="w-full text-left text-xs border border-border-gray rounded-xl overflow-hidden">
                    <thead>
                      <tr className="bg-soft-gray text-deep-navy font-bold border-b border-border-gray">
                        <th className="p-2.5">Description</th>
                        <th className="p-2.5">Category</th>
                        <th className="p-2.5 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-gray">
                      {selectedInvoice.items.map((item, i) => (
                        <tr key={i} className="hover:bg-soft-gray/50">
                          <td className="p-2.5 font-semibold text-deep-navy">{item.description}</td>
                          <td className="p-2.5 text-muted-navy">{item.category}</td>
                          <td className="p-2.5 text-right font-bold text-deep-navy">{item.totalPrice || (item as any).price} ETB</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Insurance 80/20 Calculation Card */}
                <div className="bg-soft-gray p-4 rounded-xl border border-border-gray space-y-2 text-xs">
                  <div className="flex justify-between text-muted-navy">
                    <span>Subtotal Charges:</span>
                    <span className="font-bold text-deep-navy">{selectedInvoice.subtotal} ETB</span>
                  </div>
                  <div className="flex justify-between text-emerald-800 font-medium">
                    <span>Insurance Coverage ({selectedInvoice.insuranceCoveragePercent}%):</span>
                    <span>- {selectedInvoice.insuranceAmount} ETB</span>
                  </div>
                  <div className="flex justify-between text-sm font-bold text-deep-navy pt-2 border-t border-border-gray">
                    <span>Net Patient Responsibility:</span>
                    <span>{selectedInvoice.patientAmount} ETB</span>
                  </div>
                </div>

                {/* Checkout Payment Form */}
                {selectedInvoice.paymentStatus !== 'PAID' ? (
                  <form onSubmit={handleProcessPayment} className="p-4 border border-border-gray rounded-xl space-y-4 bg-white">
                    <h3 className="text-xs font-bold text-deep-navy uppercase">Process Payment Settlement</h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-deep-navy mb-1">Payment Method</label>
                        <select
                          value={paymentMethod}
                          onChange={(e) => setPaymentMethod(e.target.value as any)}
                          className="w-full p-2.5 bg-soft-gray border border-border-gray rounded-xl text-xs text-deep-navy font-semibold outline-none"
                        >
                          <option value="Cash">💵 Cash</option>
                          <option value="Mobile Payment">📱 Mobile Payment (Telebirr / CBE Birr)</option>
                          <option value="Bank Transfer">🏛️ Bank Transfer / CBE Direct</option>
                          <option value="Card">💳 POS Debit / Credit Card</option>
                          <option value="Insurance">🛡️ Insurance Provider Direct</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-deep-navy mb-1">Amount to Collect (ETB)</label>
                        <input
                          type="number"
                          required
                          value={payAmount}
                          onChange={(e) => setPayAmount(Number(e.target.value))}
                          className="w-full p-2.5 bg-soft-gray border border-border-gray rounded-xl text-xs font-bold text-deep-navy outline-none"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        className="bg-emerald-600 text-white hover:bg-emerald-700 font-bold text-xs px-6 py-2.5 rounded-xl shadow-md transition-all flex items-center gap-2"
                      >
                        <DollarSign className="w-4 h-4" />
                        <span>Settle Bill & Issue Official Receipt</span>
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-center text-emerald-800 text-xs font-bold flex items-center justify-center gap-2">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                    <span>INVOICE FULLY PAID — RECEIPT {selectedInvoice.receiptId}</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="bg-white rounded-2xl p-12 text-center shadow-sm border border-border-gray space-y-3">
                <CreditCard className="w-12 h-12 text-muted-navy mx-auto opacity-40" />
                <h3 className="text-lg font-bold text-deep-navy">No Invoice Selected</h3>
                <p className="text-xs text-muted-navy max-w-sm mx-auto">
                  Select a patient invoice from the worklist to settle payment and print receipt.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB CONTENT 2: DAILY SHIFT CLOSEOUT & DRAWER RECONCILIATION */}
      {viewTab === 'daily_closeout' && (
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-border-gray space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border-gray pb-4">
            <div>
              <h2 className="text-base font-bold text-deep-navy flex items-center gap-2">
                <Lock className="w-5 h-5 text-purple-700" />
                <span>Daily Cashier Shift Closeout & Drawer Reconciliation</span>
              </h2>
              <p className="text-xs text-muted-navy mt-0.5">
                Reconcile physical cash with system receipts for date <strong className="text-deep-navy">{dateRangeMode === 'today' ? todayStr : selectedDate}</strong> and record an official closeout audit slip.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-purple-900 bg-purple-50 px-3 py-1.5 rounded-xl border border-purple-200">
                Cashier: {user?.name || 'Chief Cashier'}
              </span>
            </div>
          </div>

          {/* Shift Closeout Form */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Left Box: Drawer Reconciliation Inputs */}
            <div className="p-5 bg-soft-gray rounded-2xl border border-border-gray space-y-4">
              <h3 className="text-xs font-bold text-deep-navy uppercase tracking-wider">Drawer Reconciliation Inputs</h3>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-deep-navy mb-1">Shift Type *</label>
                  <select
                    value={shiftType}
                    onChange={(e) => setShiftType(e.target.value as any)}
                    className="w-full p-2.5 bg-white border border-border-gray rounded-xl text-xs font-bold text-deep-navy outline-none"
                  >
                    <option value="Morning">Morning Shift (8 AM - 2 PM)</option>
                    <option value="Afternoon">Afternoon Shift (2 PM - 8 PM)</option>
                    <option value="Night">Night Shift (8 PM - 8 AM)</option>
                    <option value="Full Day">Full Day Settlement</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-deep-navy mb-1">Opening Cash Float (ETB) *</label>
                  <input
                    type="number"
                    value={openingFloat}
                    onChange={(e) => setOpeningFloat(Number(e.target.value))}
                    className="w-full p-2.5 bg-white border border-border-gray rounded-xl text-xs font-bold text-deep-navy outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-deep-navy mb-1">Actual Physical Cash Counted in Drawer (ETB) *</label>
                <input
                  type="number"
                  value={actualCashCounted}
                  onChange={(e) => setActualCashCounted(Number(e.target.value))}
                  className="w-full p-3 bg-white border-2 border-purple-300 rounded-xl text-base font-extrabold text-deep-navy outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-deep-navy mb-1">Shift Notes & Variance Remarks</label>
                <textarea
                  rows={2}
                  value={closeoutNotes}
                  onChange={(e) => setCloseoutNotes(e.target.value)}
                  placeholder="e.g. Exact drawer match, verified by supervisor..."
                  className="w-full p-2.5 bg-white border border-border-gray rounded-xl text-xs text-deep-navy outline-none resize-none"
                />
              </div>
            </div>

            {/* Right Box: Live Calculations & Balance Check */}
            <div className="p-5 bg-purple-50/60 rounded-2xl border border-purple-200 space-y-4 flex flex-col justify-between">
              <div className="space-y-3">
                <h3 className="text-xs font-bold text-purple-950 uppercase tracking-wider">Automated Drawer Reconciliation Calculation</h3>

                <div className="space-y-2 text-xs">
                  <div className="flex justify-between text-muted-navy">
                    <span>Opening Float:</span>
                    <span className="font-bold text-deep-navy">{openingFloat.toLocaleString()} ETB</span>
                  </div>
                  <div className="flex justify-between text-muted-navy">
                    <span>Total Cash Collected on System:</span>
                    <span className="font-bold text-emerald-700">+{dailyFinancials.totalCashCollected.toLocaleString()} ETB</span>
                  </div>
                  <div className="flex justify-between text-sm font-bold text-deep-navy pt-2 border-t border-purple-200">
                    <span>Expected Drawer Total:</span>
                    <span className="font-mono">{dailyFinancials.expectedDrawerCash.toLocaleString()} ETB</span>
                  </div>
                  <div className="flex justify-between text-sm font-bold text-purple-900">
                    <span>Physical Cash Counted:</span>
                    <span className="font-mono">{actualCashCounted.toLocaleString()} ETB</span>
                  </div>

                  {/* Discrepancy / Variance Display */}
                  <div className={`p-3 rounded-xl border flex items-center justify-between text-xs font-bold ${
                    dailyFinancials.variance === 0
                      ? 'bg-emerald-100/70 border-emerald-300 text-emerald-900'
                      : dailyFinancials.variance > 0
                      ? 'bg-blue-100/70 border-blue-300 text-blue-900'
                      : 'bg-red-100/70 border-red-300 text-red-900'
                  }`}>
                    <span className="flex items-center gap-1.5">
                      {dailyFinancials.variance === 0 ? (
                        <CheckCircle className="w-4 h-4 text-emerald-700" />
                      ) : (
                        <AlertCircle className="w-4 h-4" />
                      )}
                      <span>
                        {dailyFinancials.variance === 0
                          ? 'Drawer Balanced (Exact Match)'
                          : dailyFinancials.variance > 0
                          ? 'Drawer Over (Surplus)'
                          : 'Drawer Short (Deficit)'}
                      </span>
                    </span>
                    <span className="font-mono text-sm">
                      {dailyFinancials.variance > 0 ? `+${dailyFinancials.variance}` : dailyFinancials.variance} ETB
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleRecordDailyCloseout}
                className="w-full py-3 bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold rounded-xl shadow-md transition-all flex items-center justify-center gap-2"
              >
                <Lock className="w-4 h-4" />
                <span>🔒 Lock & Record Daily Cashier Shift Closeout</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB CONTENT 3: SAVED DAILY CLOSEOUT AUDIT RECORDS */}
      {viewTab === 'closeout_history' && (
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-border-gray space-y-4">
          <div className="flex justify-between items-center border-b border-border-gray pb-3">
            <h3 className="text-xs font-bold text-deep-navy uppercase tracking-wider">Recorded Daily Cashier Registers & Audit Statements</h3>
            <span className="text-xs text-muted-navy">{savedCloseouts.length} Total Saved Shifts</span>
          </div>

          {savedCloseouts.length === 0 ? (
            <div className="text-center py-12 text-xs text-muted-navy space-y-2">
              <Lock className="w-8 h-8 mx-auto text-gray-300" />
              <p>No shift closeouts recorded yet. Close a shift under the Daily Shift Closeout tab to save an audit record.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {savedCloseouts.map((rec) => (
                <div key={rec.closeoutId} className="p-4 rounded-xl border border-border-gray bg-soft-gray/50 space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="font-mono text-xs font-bold text-deep-navy">{rec.closeoutId}</span>
                    <span className="text-[10px] font-bold bg-purple-100 text-purple-900 px-2 py-0.5 rounded-full">{rec.shift}</span>
                  </div>

                  <div className="space-y-1 text-xs">
                    <div className="flex justify-between text-muted-navy">
                      <span>Date:</span>
                      <span className="font-semibold text-deep-navy">{rec.date}</span>
                    </div>
                    <div className="flex justify-between text-muted-navy">
                      <span>Cashier:</span>
                      <span className="font-semibold text-deep-navy">{rec.cashierName}</span>
                    </div>
                    <div className="flex justify-between text-muted-navy">
                      <span>Total Revenue:</span>
                      <span className="font-bold text-emerald-700">{rec.totalDailyRevenue.toLocaleString()} ETB</span>
                    </div>
                    <div className="flex justify-between text-muted-navy">
                      <span>Cash Drawer:</span>
                      <span className="font-mono font-bold text-deep-navy">{rec.actualCashCounted.toLocaleString()} ETB</span>
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      setSelectedCloseoutReport(rec);
                      setShowCloseoutModal(true);
                    }}
                    className="w-full py-2 bg-white hover:bg-gray-100 text-deep-navy text-xs font-bold rounded-xl border border-border-gray transition-all flex items-center justify-center gap-1.5"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>View & Print Audit Slip</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* PRINTABLE OFFICIAL RECEIPT MODAL */}
      {showReceiptModal && selectedInvoice && (
        <div className="fixed inset-0 bg-deep-navy/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-xl border border-border-gray overflow-hidden">
            <div className="p-4 bg-soft-gray border-b border-border-gray flex justify-between items-center">
              <span className="font-bold text-deep-navy text-sm">Official Payment Receipt</span>
              <button onClick={() => setShowReceiptModal(false)} className="text-muted-navy font-bold">✕</button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="text-center border-b border-border-gray pb-3 space-y-1">
                <h2 className="font-extrabold text-base text-deep-navy tracking-tight">MEDICARE HOSPITAL & DIAGNOSTICS</h2>
                <p className="text-muted-navy text-[11px]">Central Cashier Desk & Financial Receipt</p>
                <p className="font-mono font-bold text-deep-navy text-xs mt-1 bg-slate-100 inline-block px-2.5 py-0.5 rounded border">
                  {selectedInvoice.receiptId || `REC-${selectedInvoice.invoiceId}`}
                </p>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-muted-navy">Patient:</span>
                  <span className="font-bold text-deep-navy">{selectedInvoice.patientName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-navy">Invoice / Visit Ref:</span>
                  <span className="font-mono text-deep-navy">{selectedInvoice.invoiceId} ({selectedInvoice.visitId})</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-navy">Payment Method:</span>
                  <span className="font-semibold text-deep-navy">{selectedInvoice.paymentMethod || paymentMethod}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-navy">Cashier:</span>
                  <span className="font-semibold text-deep-navy">{selectedInvoice.cashierName || user?.name || 'Cashier Desk'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-navy">Date Paid:</span>
                  <span className="text-deep-navy">{new Date().toLocaleString()}</span>
                </div>
              </div>

              {/* Itemized list */}
              <div className="border-t border-b border-border-gray py-2 space-y-1">
                {selectedInvoice.items.map((it, idx) => (
                  <div key={idx} className="flex justify-between text-[11px]">
                    <span className="text-deep-navy truncate max-w-[240px]">{it.description}</span>
                    <span className="font-mono font-bold text-deep-navy">{it.totalPrice || (it as any).price} ETB</span>
                  </div>
                ))}
              </div>

              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl space-y-1">
                <div className="flex justify-between font-extrabold text-emerald-950 text-sm">
                  <span>Total Amount Paid:</span>
                  <span>{selectedInvoice.paidAmount || payAmount} ETB</span>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  onClick={() => window.print()}
                  className="bg-deep-navy text-white hover:bg-deep-navy/90 font-bold px-5 py-2.5 rounded-xl text-xs flex items-center gap-1.5 shadow-md transition-all"
                >
                  <Printer className="w-4 h-4 text-soft-aqua" />
                  <span>Print Receipt</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PRINTABLE DAILY SHIFT AUDIT REPORT MODAL */}
      {showCloseoutModal && selectedCloseoutReport && (
        <div className="fixed inset-0 bg-deep-navy/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-xl border border-border-gray overflow-hidden">
            <div className="p-4 bg-purple-900 text-white flex justify-between items-center">
              <span className="font-bold text-sm flex items-center gap-2">
                <Lock className="w-4 h-4 text-purple-300" />
                <span>Daily Cashier Closeout Audit Statement (Z-Report)</span>
              </span>
              <button onClick={() => setShowCloseoutModal(false)} className="text-purple-200 font-bold">✕</button>
            </div>

            <div className="p-6 space-y-4 text-xs max-h-[80vh] overflow-y-auto">
              <div className="text-center border-b border-border-gray pb-3 space-y-0.5">
                <h2 className="font-extrabold text-base text-deep-navy">MEDICARE HOSPITAL & HEALTH SERVICES</h2>
                <p className="text-muted-navy text-[11px]">Official Daily Financial Register & Shift Audit Slip</p>
                <p className="font-mono font-bold text-purple-900 text-xs mt-1 bg-purple-50 inline-block px-3 py-0.5 rounded border border-purple-200">
                  {selectedCloseoutReport.closeoutId} • {selectedCloseoutReport.date} ({selectedCloseoutReport.shift})
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs bg-soft-gray p-3 rounded-xl">
                <div><span className="text-muted-navy">Cashier:</span> <strong className="text-deep-navy">{selectedCloseoutReport.cashierName}</strong></div>
                <div><span className="text-muted-navy">Shift:</span> <strong className="text-deep-navy">{selectedCloseoutReport.shift}</strong></div>
                <div><span className="text-muted-navy">Invoices Settled:</span> <strong className="text-deep-navy">{selectedCloseoutReport.totalInvoicesCount}</strong></div>
                <div><span className="text-muted-navy">Generated At:</span> <span className="font-mono text-deep-navy">{new Date(selectedCloseoutReport.timestamp).toLocaleTimeString()}</span></div>
              </div>

              {/* Department Breakdown */}
              <div className="space-y-1.5">
                <h4 className="font-bold text-deep-navy uppercase text-[10px] tracking-wider">Revenue Breakdown by Department:</h4>
                <div className="divide-y divide-border-gray border rounded-xl p-2 bg-slate-50">
                  {Object.entries(selectedCloseoutReport.departmentBreakdown).map(([dept, amt]) => (
                    <div key={dept} className="flex justify-between py-1 text-[11px]">
                      <span className="text-muted-navy">{dept}:</span>
                      <span className="font-mono font-bold text-deep-navy">{amt.toLocaleString()} ETB</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Drawer Cash Summary */}
              <div className="p-3 bg-purple-50 border border-purple-200 rounded-xl space-y-1">
                <div className="flex justify-between text-muted-navy text-xs">
                  <span>Opening Float:</span>
                  <span>{selectedCloseoutReport.openingFloat.toLocaleString()} ETB</span>
                </div>
                <div className="flex justify-between text-emerald-800 text-xs font-semibold">
                  <span>Total Cash Collected:</span>
                  <span>+{selectedCloseoutReport.totalCashCollected.toLocaleString()} ETB</span>
                </div>
                <div className="flex justify-between font-bold text-deep-navy text-sm pt-1 border-t border-purple-200">
                  <span>Actual Cash Drawer Count:</span>
                  <span className="font-mono">{selectedCloseoutReport.actualCashCounted.toLocaleString()} ETB</span>
                </div>
                <div className="flex justify-between font-extrabold text-xs pt-1 text-purple-950">
                  <span>Total Day Revenue:</span>
                  <span>{selectedCloseoutReport.totalDailyRevenue.toLocaleString()} ETB</span>
                </div>
              </div>

              {/* Signatures block */}
              <div className="grid grid-cols-2 gap-4 pt-4 border-t border-border-gray text-[10px] text-center">
                <div>
                  <div className="border-b border-dashed border-gray-400 pb-4 mb-1"></div>
                  <p className="font-bold text-deep-navy">Cashier Signature</p>
                </div>
                <div>
                  <div className="border-b border-dashed border-gray-400 pb-4 mb-1"></div>
                  <p className="font-bold text-deep-navy">Finance Auditor / Supervisor</p>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  onClick={() => window.print()}
                  className="bg-purple-800 text-white hover:bg-purple-900 font-bold px-5 py-2.5 rounded-xl text-xs flex items-center gap-1.5 shadow-md transition-all"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print Shift Audit Statement</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default BillingPage;

