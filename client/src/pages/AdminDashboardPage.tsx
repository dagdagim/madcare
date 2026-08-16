import React, { useState, useEffect, useMemo } from 'react';
import { 
  getAdminStatsApi, 
  getAuditLogsApi, 
  getUsersApi, 
  createUserApi,
  getPayrollRecordsApi,
  disbursePayrollApi,
  updatePayrollStatusApi,
  getPayrollSummaryApi
} from '../services/api';
import { AdminStats, AuditLog, User, Role, PayrollRecord, PayrollSummary } from '../types';
import { useSocket } from '../context/SocketContext';
import { 
  LayoutDashboard, 
  Users, 
  DollarSign, 
  Activity, 
  TestTube, 
  ShieldCheck, 
  AlertTriangle, 
  UserPlus, 
  TrendingUp, 
  PieChart as PieChartIcon,
  Search,
  CheckCircle2,
  Building2,
  Lock,
  RefreshCw,
  Clock,
  Server,
  Layers,
  HeartPulse,
  Pill,
  Radio,
  UserCheck,
  FileSpreadsheet,
  BarChart3,
  Calendar,
  Sparkles,
  Receipt,
  Wallet,
  CreditCard,
  Printer,
  FileText,
  Send,
  Building,
  ArrowUpRight,
  Landmark,
  BadgeCheck,
  Coins
} from 'lucide-react';
import { 
  AreaChart, 
  Area, 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  PieChart, 
  Pie, 
  Cell, 
  Legend 
} from 'recharts';

export const AdminDashboardPage: React.FC = () => {
  const { socket } = useSocket();
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [payrollRecords, setPayrollRecords] = useState<PayrollRecord[]>([]);
  const [payrollSummary, setPayrollSummary] = useState<PayrollSummary | null>(null);

  const [activeTab, setActiveTab] = useState<'overview' | 'payroll' | 'users' | 'workload' | 'audit' | 'system'>('overview');
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [auditSearch, setAuditSearch] = useState('');

  // Payroll Filters & Modals
  const [payrollSearch, setPayrollSearch] = useState('');
  const [payrollMonthFilter, setPayrollMonthFilter] = useState('ALL');
  const [payrollStatusFilter, setPayrollStatusFilter] = useState('ALL');
  const [payrollDeptFilter, setPayrollDeptFilter] = useState('ALL');
  const [showDisburseModal, setShowDisburseModal] = useState(false);
  const [showPayslipModal, setShowPayslipModal] = useState(false);
  const [selectedPayslip, setSelectedPayslip] = useState<PayrollRecord | null>(null);
  const [submittingPayroll, setSubmittingPayroll] = useState(false);

  // Disburse Payroll Form State
  const [payrollForm, setPayrollForm] = useState({
    employeeId: '',
    employeeName: '',
    employeeEmail: '',
    role: 'doctor',
    department: 'General Medicine',
    month: 'August 2026',
    baseSalary: 28000,
    allowances: 3500,
    bonus: 2000,
    deductions: 2200,
    paymentMethod: 'Bank Transfer (CBE)',
    notes: 'Monthly salary disbursement with clinical duty allowances'
  });

  // Calculate Net Salary Live
  const liveNetSalary = useMemo(() => {
    const b = Number(payrollForm.baseSalary) || 0;
    const a = Number(payrollForm.allowances) || 0;
    const bon = Number(payrollForm.bonus) || 0;
    const d = Number(payrollForm.deductions) || 0;
    return b + a + bon - d;
  }, [payrollForm.baseSalary, payrollForm.allowances, payrollForm.bonus, payrollForm.deductions]);

  // Add User Modal
  const [showAddUserModal, setShowAddUserModal] = useState(false);
  const [userForm, setUserForm] = useState<{
    name: string;
    email: string;
    password: string;
    role: Role;
    department: string;
    phone: string;
  }>({
    name: '',
    email: '',
    password: 'password123',
    role: 'doctor',
    department: 'Internal Medicine',
    phone: '+251 911 000 000'
  });

  const fetchData = async () => {
    try {
      setLoading(true);
      const [sRes, aRes, uRes, pRes, pSumRes] = await Promise.all([
        getAdminStatsApi(),
        getAuditLogsApi(),
        getUsersApi(),
        getPayrollRecordsApi(),
        getPayrollSummaryApi()
      ]);
      setStats(sRes.data);
      setAuditLogs(aRes.data);
      setUsers(uRes.data);
      setPayrollRecords(pRes.data);
      setPayrollSummary(pSumRes.data);
    } catch (err) {
      console.error('Fetch admin stats error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();

    if (!socket) return;
    const handleSync = () => {
      fetchData();
    };

    socket.on('payroll-disbursed', handleSync);
    socket.on('queue-update', handleSync);

    return () => {
      socket.off('payroll-disbursed', handleSync);
      socket.off('queue-update', handleSync);
    };
  }, [socket]);

  // Handle staff selection in payroll modal
  const handleSelectStaffForPayroll = (userId: string) => {
    const staff = users.find(u => (u._id === userId || (u as any).id === userId));
    if (!staff) return;

    let defaultBase = 15000;
    if (staff.role === 'doctor' || staff.role === 'super_admin') defaultBase = 28000;
    else if (staff.role === 'pharmacist' || staff.role === 'radiologist') defaultBase = 18000;
    else if (staff.role === 'lab_tech') defaultBase = 16500;
    else if (staff.role === 'nurse') defaultBase = 15500;
    else if (staff.role === 'receptionist' || staff.role === 'cashier') defaultBase = 12500;

    setPayrollForm({
      employeeId: staff._id || (staff as any).id,
      employeeName: staff.name,
      employeeEmail: staff.email,
      role: staff.role,
      department: staff.department || 'General',
      month: 'August 2026',
      baseSalary: defaultBase,
      allowances: Math.round(defaultBase * 0.15),
      bonus: 1000,
      deductions: Math.round(defaultBase * 0.08),
      paymentMethod: 'Bank Transfer (CBE)',
      notes: `Standard monthly compensation for ${staff.name}`
    });
  };

  const handleDisbursePayroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payrollForm.employeeId) {
      alert('Please select an employee');
      return;
    }
    try {
      setSubmittingPayroll(true);
      const res = await disbursePayrollApi(payrollForm);
      setSelectedPayslip(res.data);
      setShowDisburseModal(false);
      setShowPayslipModal(true);
      await fetchData();
    } catch (err: any) {
      console.error('Disburse payroll error:', err);
      alert(err.response?.data?.message || 'Failed to disburse payroll');
    } finally {
      setSubmittingPayroll(false);
    }
  };

  const handleMarkPayrollPaid = async (payrollId: string) => {
    try {
      await updatePayrollStatusApi(payrollId, 'PAID');
      await fetchData();
    } catch (err) {
      console.error('Update status error:', err);
      alert('Failed to update payroll status');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createUserApi(userForm);
      setShowAddUserModal(false);
      setUserForm({
        name: '',
        email: '',
        password: 'password123',
        role: 'doctor',
        department: 'Internal Medicine',
        phone: '+251 911 000 000'
      });
      fetchData();
      alert(`✅ Staff account for ${userForm.name} created successfully!`);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to create user');
    }
  };

  const filteredUsers = useMemo(() => {
    return users.filter(u => {
      if (roleFilter !== 'ALL' && u.role.toLowerCase() !== roleFilter.toLowerCase()) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.department || '').toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q)
      );
    });
  }, [users, roleFilter, searchQuery]);

  const filteredPayrollRecords = useMemo(() => {
    return payrollRecords.filter(r => {
      if (payrollMonthFilter !== 'ALL' && r.month !== payrollMonthFilter) return false;
      if (payrollStatusFilter !== 'ALL' && r.paymentStatus !== payrollStatusFilter) return false;
      if (payrollDeptFilter !== 'ALL' && r.department !== payrollDeptFilter) return false;
      if (!payrollSearch.trim()) return true;
      const q = payrollSearch.toLowerCase();
      return (
        r.employeeName.toLowerCase().includes(q) ||
        r.employeeEmail.toLowerCase().includes(q) ||
        r.payrollId.toLowerCase().includes(q) ||
        r.transactionReference.toLowerCase().includes(q) ||
        r.role.toLowerCase().includes(q)
      );
    });
  }, [payrollRecords, payrollMonthFilter, payrollStatusFilter, payrollDeptFilter, payrollSearch]);

  const filteredAuditLogs = useMemo(() => {
    if (!auditSearch.trim()) return auditLogs;
    const q = auditSearch.toLowerCase();
    return auditLogs.filter(l =>
      l.userName.toLowerCase().includes(q) ||
      l.action.toLowerCase().includes(q) ||
      l.details.toLowerCase().includes(q) ||
      (l.userRole || '').toLowerCase().includes(q)
    );
  }, [auditLogs, auditSearch]);

  const COLORS = ['#283B51', '#059669', '#3B82F6', '#8B5CF6', '#F59E0B', '#EC4899', '#14B8A6'];

  return (
    <div className="p-6 space-y-6">
      {/* Top Banner */}
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-border-gray flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-deep-navy flex items-center gap-2">
            <LayoutDashboard className="w-7 h-7 text-soft-aqua" />
            <span>Hospital Executive Administration & Management</span>
          </h1>
          <p className="text-xs text-muted-navy mt-1">
            Real-time hospital operations, staff salary payroll disbursement, revenue analytics, workload monitoring, and audit logs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-soft-gray p-1 rounded-xl border border-border-gray text-xs font-semibold">
            <button
              onClick={() => setActiveTab('overview')}
              className={`px-3.5 py-2 rounded-lg transition-all flex items-center gap-1.5 ${
                activeTab === 'overview' ? 'bg-deep-navy text-soft-aqua shadow-sm' : 'text-muted-navy hover:text-deep-navy'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              <span>Overview KPI</span>
            </button>

            <button
              onClick={() => setActiveTab('payroll')}
              className={`px-3.5 py-2 rounded-lg transition-all flex items-center gap-1.5 ${
                activeTab === 'payroll' ? 'bg-emerald-700 text-white shadow-sm' : 'text-muted-navy hover:text-deep-navy'
              }`}
            >
              <Wallet className="w-4 h-4" />
              <span>Employee Payroll & Salaries</span>
            </button>

            <button
              onClick={() => setActiveTab('workload')}
              className={`px-3.5 py-2 rounded-lg transition-all flex items-center gap-1.5 ${
                activeTab === 'workload' ? 'bg-deep-navy text-soft-aqua shadow-sm' : 'text-muted-navy hover:text-deep-navy'
              }`}
            >
              <Activity className="w-4 h-4" />
              <span>Workload</span>
            </button>

            <button
              onClick={() => setActiveTab('users')}
              className={`px-3.5 py-2 rounded-lg transition-all flex items-center gap-1.5 ${
                activeTab === 'users' ? 'bg-deep-navy text-soft-aqua shadow-sm' : 'text-muted-navy hover:text-deep-navy'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Staff ({users.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('audit')}
              className={`px-3.5 py-2 rounded-lg transition-all flex items-center gap-1.5 ${
                activeTab === 'audit' ? 'bg-deep-navy text-soft-aqua shadow-sm' : 'text-muted-navy hover:text-deep-navy'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Audit Trail</span>
            </button>

            <button
              onClick={() => setActiveTab('system')}
              className={`px-3.5 py-2 rounded-lg transition-all flex items-center gap-1.5 ${
                activeTab === 'system' ? 'bg-deep-navy text-soft-aqua shadow-sm' : 'text-muted-navy hover:text-deep-navy'
              }`}
            >
              <Server className="w-4 h-4" />
              <span>Health</span>
            </button>
          </div>

          <button
            onClick={fetchData}
            className="p-2.5 bg-soft-gray hover:bg-border-gray text-deep-navy rounded-xl border border-border-gray transition-all shadow-sm"
            title="Refresh Metrics"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {loading && !stats ? (
        <div className="bg-white p-12 text-center text-muted-navy rounded-2xl border border-border-gray shadow-sm">
          Loading executive metrics...
        </div>
      ) : (
        <>
          {/* TAB 1: OVERVIEW KPI & CHARTS */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* KPI Cards Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white p-5 rounded-2xl shadow-sm border border-border-gray relative overflow-hidden">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="text-[11px] font-bold text-muted-navy uppercase tracking-wider">Today's Patient Visits</span>
                      <h3 className="text-3xl font-extrabold text-deep-navy mt-1">{stats?.totalPatientsToday || 0}</h3>
                    </div>
                    <div className="p-3 bg-soft-aqua/20 rounded-xl text-deep-navy">
                      <Users className="w-6 h-6" />
                    </div>
                  </div>
                  <p className="text-xs text-emerald-600 font-semibold mt-3 flex items-center gap-1">
                    <TrendingUp className="w-3.5 h-3.5" /> +12.4% vs last week
                  </p>
                </div>

                <div className="bg-white p-5 rounded-2xl shadow-sm border border-border-gray relative overflow-hidden">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="text-[11px] font-bold text-muted-navy uppercase tracking-wider">Today's Hospital Revenue</span>
                      <h3 className="text-3xl font-extrabold text-deep-navy mt-1">
                        {(stats?.todayRevenue || 0).toLocaleString()} <span className="text-sm font-normal">ETB</span>
                      </h3>
                    </div>
                    <div className="p-3 bg-emerald-100 text-emerald-800 rounded-xl">
                      <DollarSign className="w-6 h-6" />
                    </div>
                  </div>
                  <p className="text-xs text-muted-navy mt-3">Collected across all service points</p>
                </div>

                <div className="bg-white p-5 rounded-2xl shadow-sm border border-border-gray relative overflow-hidden">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="text-[11px] font-bold text-muted-navy uppercase tracking-wider">Pending Receivables</span>
                      <h3 className="text-3xl font-extrabold text-amber-900 mt-1">{stats?.pendingPaymentsCount || 0}</h3>
                    </div>
                    <div className="p-3 bg-amber-100 text-amber-800 rounded-xl">
                      <Clock className="w-6 h-6" />
                    </div>
                  </div>
                  <p className="text-xs text-amber-800 font-medium mt-3">Invoices pending at reception desk</p>
                </div>

                <div className="bg-white p-5 rounded-2xl shadow-sm border border-border-gray relative overflow-hidden">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="text-[11px] font-bold text-muted-navy uppercase tracking-wider">Pharmacy Low Stock</span>
                      <h3 className="text-3xl font-extrabold text-rose-900 mt-1">{stats?.lowStockMedicinesCount || 0}</h3>
                    </div>
                    <div className="p-3 bg-rose-100 text-rose-800 rounded-xl">
                      <AlertTriangle className="w-6 h-6" />
                    </div>
                  </div>
                  <p className="text-xs text-rose-800 font-medium mt-3">Medicines below minimum threshold</p>
                </div>
              </div>

              {/* Data Visualization Charts Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Area Chart: Patient Visit Volume Trends */}
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-border-gray lg:col-span-2 space-y-4">
                  <div className="flex justify-between items-center border-b border-border-gray pb-3">
                    <div>
                      <h2 className="text-sm font-bold text-deep-navy uppercase tracking-wider">
                        Patient Visit Throughput Trends
                      </h2>
                      <p className="text-xs text-muted-navy">Daily patient registration and consultation volume</p>
                    </div>
                    <span className="text-xs font-mono font-bold text-deep-navy bg-soft-gray px-2.5 py-1 rounded-lg border">
                      Last 7 Days
                    </span>
                  </div>

                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={stats?.visitTrends || []} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                        <defs>
                          <linearGradient id="colorVisits" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#283B51" stopOpacity={0.4}/>
                            <stop offset="95%" stopColor="#283B51" stopOpacity={0.0}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                        <XAxis dataKey="day" stroke="#94a3b8" fontSize={11} />
                        <YAxis stroke="#94a3b8" fontSize={11} />
                        <Tooltip />
                        <Area type="monotone" dataKey="visits" stroke="#283B51" strokeWidth={3} fillOpacity={1} fill="url(#colorVisits)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Pie Chart: Department Distribution */}
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-border-gray space-y-4">
                  <div className="border-b border-border-gray pb-3">
                    <h2 className="text-sm font-bold text-deep-navy uppercase tracking-wider">
                      Department Patient Distribution
                    </h2>
                    <p className="text-xs text-muted-navy">Active consultations by clinical specialty</p>
                  </div>

                  <div className="h-64 w-full flex items-center justify-center">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={stats?.departmentDistribution || []}
                          cx="50%"
                          cy="50%"
                          innerRadius={50}
                          outerRadius={80}
                          paddingAngle={4}
                          dataKey="value"
                        >
                          {(stats?.departmentDistribution || []).map((_, index) => (
                            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: '11px' }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 2: EMPLOYEE PAYROLL & SALARIES DISBURSEMENT                            */}
          {/* ========================================================================= */}
          {activeTab === 'payroll' && (
            <div className="space-y-6">
              {/* Payroll Summary Header Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white p-5 rounded-2xl border border-border-gray shadow-sm">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="text-[11px] font-bold text-muted-navy uppercase tracking-wider">Monthly Payroll Budget</span>
                      <h3 className="text-2xl font-extrabold text-deep-navy mt-1">
                        {(payrollSummary?.totalBudget || 0).toLocaleString()} <span className="text-xs font-normal">ETB</span>
                      </h3>
                    </div>
                    <div className="p-3 bg-slate-100 text-deep-navy rounded-xl">
                      <Landmark className="w-5 h-5" />
                    </div>
                  </div>
                  <p className="text-xs text-muted-navy mt-2">Active Month: <strong className="text-deep-navy font-bold">{payrollSummary?.currentMonth || 'August 2026'}</strong></p>
                </div>

                <div className="bg-emerald-50 p-5 rounded-2xl border border-emerald-200 shadow-sm">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider">Total Disbursed & Paid</span>
                      <h3 className="text-2xl font-extrabold text-emerald-950 mt-1">
                        {(payrollSummary?.totalPaid || 0).toLocaleString()} <span className="text-xs font-normal">ETB</span>
                      </h3>
                    </div>
                    <div className="p-3 bg-emerald-200 text-emerald-900 rounded-xl">
                      <CheckCircle2 className="w-5 h-5" />
                    </div>
                  </div>
                  <p className="text-xs text-emerald-800 font-semibold mt-2">
                    {payrollSummary?.employeesPaidCount || 0} Staff Disbursed Successfully
                  </p>
                </div>

                <div className="bg-amber-50 p-5 rounded-2xl border border-amber-200 shadow-sm">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="text-[11px] font-bold text-amber-800 uppercase tracking-wider">Pending Disbursements</span>
                      <h3 className="text-2xl font-extrabold text-amber-950 mt-1">
                        {(payrollSummary?.totalPending || 0).toLocaleString()} <span className="text-xs font-normal">ETB</span>
                      </h3>
                    </div>
                    <div className="p-3 bg-amber-200 text-amber-900 rounded-xl">
                      <Clock className="w-5 h-5" />
                    </div>
                  </div>
                  <p className="text-xs text-amber-800 font-medium mt-2">Awaiting approval or transfer</p>
                </div>

                <div className="bg-white p-5 rounded-2xl border border-border-gray shadow-sm flex flex-col justify-between">
                  <div>
                    <span className="text-[11px] font-bold text-muted-navy uppercase tracking-wider">Hospital Staff on Payroll</span>
                    <h3 className="text-2xl font-extrabold text-deep-navy mt-1">{users.length} Active Staff</h3>
                  </div>
                  <button
                    onClick={() => {
                      if (users.length > 0) handleSelectStaffForPayroll(users[0]._id || (users[0] as any).id);
                      setShowDisburseModal(true);
                    }}
                    className="w-full py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-xl shadow-md transition-all flex items-center justify-center gap-1.5 mt-3"
                  >
                    <Coins className="w-4 h-4" />
                    <span>Pay Employee Salary</span>
                  </button>
                </div>
              </div>

              {/* Search & Filter Toolbar */}
              <div className="bg-white p-5 rounded-2xl shadow-sm border border-border-gray space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex-1 relative">
                    <Search className="w-4 h-4 absolute left-3 top-3 text-muted-navy" />
                    <input
                      type="text"
                      placeholder="Search by Employee Name, Role, Transaction Ref, or Payroll ID..."
                      value={payrollSearch}
                      onChange={e => setPayrollSearch(e.target.value)}
                      className="w-full pl-9 pr-3 py-2.5 bg-soft-gray border border-border-gray rounded-xl text-xs outline-none text-deep-navy font-medium"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {/* Month Filter */}
                    <select
                      value={payrollMonthFilter}
                      onChange={e => setPayrollMonthFilter(e.target.value)}
                      className="px-3 py-2 bg-soft-gray border border-border-gray rounded-xl text-xs font-bold text-deep-navy outline-none"
                    >
                      <option value="ALL">All Months</option>
                      <option value="August 2026">August 2026</option>
                      <option value="July 2026">July 2026</option>
                      <option value="June 2026">June 2026</option>
                    </select>

                    {/* Status Filter */}
                    <select
                      value={payrollStatusFilter}
                      onChange={e => setPayrollStatusFilter(e.target.value)}
                      className="px-3 py-2 bg-soft-gray border border-border-gray rounded-xl text-xs font-bold text-deep-navy outline-none"
                    >
                      <option value="ALL">All Statuses</option>
                      <option value="PAID">Paid Only</option>
                      <option value="PENDING">Pending Only</option>
                      <option value="PROCESSING">Processing</option>
                    </select>

                    <button
                      onClick={() => {
                        if (users.length > 0) handleSelectStaffForPayroll(users[0]._id || (users[0] as any).id);
                        setShowDisburseModal(true);
                      }}
                      className="px-4 py-2 bg-deep-navy text-soft-aqua text-xs font-bold rounded-xl hover:bg-deep-navy/90 transition-all flex items-center gap-1.5 shadow-sm"
                    >
                      <PlusIcon className="w-4 h-4" />
                      <span>New Disbursement</span>
                    </button>
                  </div>
                </div>

                {/* Payroll Table */}
                <div className="overflow-x-auto border border-border-gray rounded-xl">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-soft-gray text-deep-navy font-bold uppercase border-b border-border-gray">
                        <th className="p-3">Payroll ID</th>
                        <th className="p-3">Employee</th>
                        <th className="p-3">Role & Dept</th>
                        <th className="p-3">Month</th>
                        <th className="p-3">Base Salary</th>
                        <th className="p-3">Allowances</th>
                        <th className="p-3">Deductions</th>
                        <th className="p-3">Net Disbursed</th>
                        <th className="p-3">Payment Channel</th>
                        <th className="p-3">Status</th>
                        <th className="p-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-gray">
                      {filteredPayrollRecords.length === 0 ? (
                        <tr>
                          <td colSpan={11} className="text-center py-12 text-xs text-muted-navy">
                            No payroll records found matching the filter criteria.
                          </td>
                        </tr>
                      ) : (
                        filteredPayrollRecords.map((r) => {
                          const isPaid = r.paymentStatus === 'PAID';
                          return (
                            <tr key={r._id || r.payrollId} className="hover:bg-soft-gray/50 transition-colors">
                              <td className="p-3 font-mono font-bold text-deep-navy">{r.payrollId}</td>
                              <td className="p-3 font-bold text-deep-navy">
                                {r.employeeName}
                                <span className="block text-[10px] text-muted-navy font-normal">{r.employeeEmail}</span>
                              </td>
                              <td className="p-3 text-deep-navy">
                                <span className="capitalize font-semibold">{r.role}</span>
                                <span className="block text-[10px] text-muted-navy">{r.department}</span>
                              </td>
                              <td className="p-3 font-medium text-deep-navy">{r.month}</td>
                              <td className="p-3 font-medium text-deep-navy">{r.baseSalary.toLocaleString()} ETB</td>
                              <td className="p-3 text-emerald-700 font-medium">+{(r.allowances + (r.bonus || 0)).toLocaleString()} ETB</td>
                              <td className="p-3 text-rose-700 font-medium">-{(r.deductions || 0).toLocaleString()} ETB</td>
                              <td className="p-3 font-extrabold text-deep-navy text-sm">{r.netSalary.toLocaleString()} ETB</td>
                              <td className="p-3">
                                <span className="text-[11px] font-semibold text-deep-navy block">{r.paymentMethod}</span>
                                <span className="font-mono text-[10px] text-muted-navy">{r.transactionReference}</span>
                              </td>
                              <td className="p-3">
                                <span
                                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${
                                    isPaid
                                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                      : 'bg-amber-100 text-amber-800 border-amber-300'
                                  }`}
                                >
                                  {r.paymentStatus}
                                </span>
                              </td>
                              <td className="p-3 text-right">
                                <div className="flex items-center justify-end gap-1.5">
                                  {!isPaid && (
                                    <button
                                      onClick={() => handleMarkPayrollPaid(r._id || r.payrollId)}
                                      className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white text-[10px] font-bold rounded-lg shadow-sm"
                                    >
                                      Mark Paid
                                    </button>
                                  )}
                                  <button
                                    onClick={() => {
                                      setSelectedPayslip(r);
                                      setShowPayslipModal(true);
                                    }}
                                    className="px-2.5 py-1 bg-soft-gray hover:bg-border-gray text-deep-navy border border-border-gray text-[10px] font-bold rounded-lg flex items-center gap-1"
                                    title="View & Print Payslip"
                                  >
                                    <Printer className="w-3 h-3" />
                                    <span>Slip</span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: DEPARTMENT LIVE WORKLOAD MONITOR */}
          {activeTab === 'workload' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[
                { name: 'Card Room & Reception Desk', icon: Building2, status: 'Active (2 Desks)', queueCount: 'Normal Flow', color: 'border-blue-200 bg-blue-50/30' },
                { name: 'Nurse Triage & Vitals', icon: HeartPulse, status: 'Active (3 Stations)', queueCount: '1-2 Mins Wait', color: 'border-emerald-200 bg-emerald-50/30' },
                { name: 'Doctor Consultation Clinics', icon: Activity, status: '4 Doctors Active', queueCount: `${stats?.doctorsCount || 2} In Practice`, color: 'border-purple-200 bg-purple-50/30' },
                { name: 'Diagnostic Pathology Laboratory', icon: TestTube, status: 'Automated Assays', queueCount: `${stats?.labTestsToday || 0} Orders Today`, color: 'border-purple-200 bg-purple-50/30' },
                { name: 'Radiology & Imaging Suite', icon: Radio, status: 'X-Ray & US Ready', queueCount: 'On Schedule', color: 'border-cyan-200 bg-cyan-50/30' },
                { name: 'Central Hospital Pharmacy', icon: Pill, status: 'Dispensing Online', queueCount: 'Rx Verification Live', color: 'border-emerald-200 bg-emerald-50/30' },
              ].map((dept, i) => (
                <div key={i} className={`p-5 rounded-2xl border shadow-sm space-y-3 ${dept.color}`}>
                  <div className="flex justify-between items-start">
                    <div className="p-3 bg-white rounded-xl shadow-sm border border-border-gray text-deep-navy">
                      <dept.icon className="w-6 h-6" />
                    </div>
                    <span className="bg-emerald-100 text-emerald-800 text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                      OPERATIONAL
                    </span>
                  </div>
                  <div>
                    <h3 className="font-bold text-sm text-deep-navy">{dept.name}</h3>
                    <p className="text-xs text-muted-navy mt-0.5">{dept.status}</p>
                  </div>
                  <div className="pt-2 border-t border-border-gray/60 flex justify-between text-xs text-muted-navy font-medium">
                    <span>Workload Status:</span>
                    <span className="font-bold text-deep-navy">{dept.queueCount}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* TAB 4: STAFF DIRECTORY & RBAC */}
          {activeTab === 'users' && (
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-border-gray space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border-gray pb-4">
                <div>
                  <h2 className="text-sm font-bold text-deep-navy uppercase tracking-wider">
                    Hospital Staff Directory & Access Control
                  </h2>
                  <p className="text-xs text-muted-navy mt-0.5">Manage accounts, clinical roles, departments, and credentials.</p>
                </div>
                <button
                  onClick={() => setShowAddUserModal(true)}
                  className="px-4 py-2.5 bg-deep-navy text-soft-aqua text-xs font-bold rounded-xl hover:bg-deep-navy/90 transition-all flex items-center gap-1.5 shadow-sm"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Add New Staff User</span>
                </button>
              </div>

              {/* Filters */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 absolute left-3 top-2.5 text-muted-navy" />
                  <input
                    type="text"
                    placeholder="Search staff by name, email, department, or role..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 bg-soft-gray border border-border-gray rounded-xl text-xs outline-none text-deep-navy font-medium"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-deep-navy">Role Filter:</span>
                  <select
                    value={roleFilter}
                    onChange={(e) => setRoleFilter(e.target.value)}
                    className="px-3 py-2 bg-soft-gray border border-border-gray rounded-xl text-xs font-bold text-deep-navy outline-none capitalize"
                  >
                    <option value="ALL">All Roles</option>
                    <option value="doctor">Doctors</option>
                    <option value="nurse">Nurses</option>
                    <option value="receptionist">Receptionists</option>
                    <option value="lab_tech">Lab Technologists</option>
                    <option value="radiologist">Radiologists</option>
                    <option value="pharmacist">Pharmacists</option>
                    <option value="cashier">Cashiers</option>
                    <option value="admin">Administrators</option>
                  </select>
                </div>
              </div>

              <div className="overflow-x-auto border border-border-gray rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-soft-gray text-deep-navy font-bold uppercase border-b border-border-gray">
                      <th className="p-3">Staff Name</th>
                      <th className="p-3">Role</th>
                      <th className="p-3">Department</th>
                      <th className="p-3">Email Address</th>
                      <th className="p-3">Phone</th>
                      <th className="p-3">Quick Pay</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-gray">
                    {filteredUsers.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="text-center py-8 text-xs text-muted-navy">
                          No staff users found matching criteria.
                        </td>
                      </tr>
                    ) : (
                      filteredUsers.map((u) => (
                        <tr key={u._id || (u as any).id} className="hover:bg-soft-gray/50 transition-colors">
                          <td className="p-3 font-bold text-deep-navy">{u.name}</td>
                          <td className="p-3">
                            <span className="px-2.5 py-0.5 bg-deep-navy text-soft-aqua rounded-full font-bold text-[10px] uppercase">
                              {u.role}
                            </span>
                          </td>
                          <td className="p-3 text-deep-navy font-medium">{u.department || 'General'}</td>
                          <td className="p-3 text-muted-navy font-mono text-[11px]">{u.email}</td>
                          <td className="p-3 text-muted-navy font-mono text-[11px]">{u.phone || 'N/A'}</td>
                          <td className="p-3">
                            <button
                              onClick={() => {
                                handleSelectStaffForPayroll(u._id || (u as any).id);
                                setShowDisburseModal(true);
                              }}
                              className="px-2.5 py-1 bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-100 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-all"
                            >
                              <DollarSign className="w-3 h-3" />
                              <span>Pay Salary</span>
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 5: AUDIT TRAIL LOGS */}
          {activeTab === 'audit' && (
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-border-gray space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border-gray pb-4">
                <div>
                  <h2 className="text-sm font-bold text-deep-navy uppercase tracking-wider">
                    Hospital Immutable Audit Trail
                  </h2>
                  <p className="text-xs text-muted-navy mt-0.5">Chronological record of user actions, logins, payments, and prescriptions.</p>
                </div>
                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 absolute left-3 top-2.5 text-muted-navy" />
                  <input
                    type="text"
                    placeholder="Search logs by user, action, details..."
                    value={auditSearch}
                    onChange={(e) => setAuditSearch(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 bg-soft-gray border border-border-gray rounded-xl text-xs outline-none text-deep-navy font-medium"
                  />
                </div>
              </div>

              <div className="overflow-x-auto border border-border-gray rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-soft-gray text-deep-navy font-bold uppercase border-b border-border-gray">
                      <th className="p-3">Timestamp</th>
                      <th className="p-3">Staff User</th>
                      <th className="p-3">Action Type</th>
                      <th className="p-3">Activity Description</th>
                      <th className="p-3">IP Address</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-gray">
                    {filteredAuditLogs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="text-center py-8 text-xs text-muted-navy">
                          No audit logs found matching criteria.
                        </td>
                      </tr>
                    ) : (
                      filteredAuditLogs.map(log => (
                        <tr key={log._id} className="hover:bg-soft-gray/50 transition-colors">
                          <td className="p-3 font-mono text-muted-navy whitespace-nowrap">
                            {new Date(log.createdAt).toLocaleString()}
                          </td>
                          <td className="p-3 font-bold text-deep-navy">
                            {log.userName} <span className="text-[10px] text-muted-navy font-normal">({log.userRole})</span>
                          </td>
                          <td className="p-3">
                            <span className="px-2 py-0.5 bg-deep-navy/10 text-deep-navy font-mono font-bold rounded text-[11px] border">
                              {log.action}
                            </span>
                          </td>
                          <td className="p-3 text-deep-navy font-medium">{log.details}</td>
                          <td className="p-3 text-muted-navy font-mono text-[11px]">{log.ipAddress || '127.0.0.1'}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 6: SYSTEM HEALTH & ARCHITECTURE */}
          {activeTab === 'system' && (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl p-6 shadow-sm border border-border-gray space-y-4">
                <div className="border-b border-border-gray pb-3">
                  <h2 className="text-sm font-bold text-deep-navy uppercase tracking-wider flex items-center gap-2">
                    <Server className="w-5 h-5 text-soft-aqua" />
                    <span>HIMS Infrastructure & System Health Status</span>
                  </h2>
                  <p className="text-xs text-muted-navy mt-0.5">Core services, database connection, real-time WebSocket signals, and security protocols.</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-xs text-emerald-950">Database Engine</span>
                      <span className="bg-emerald-200 text-emerald-900 text-[10px] font-extrabold px-2 py-0.5 rounded-full">CONNECTED</span>
                    </div>
                    <p className="text-xs text-emerald-900 font-mono">MongoDB Atlas Cloud Cluster</p>
                    <p className="text-[11px] text-emerald-800">Latency: 24ms • Automatic Failover In-Memory Store</p>
                  </div>

                  <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-xs text-emerald-950">WebSocket Real-Time Gateway</span>
                      <span className="bg-emerald-200 text-emerald-900 text-[10px] font-extrabold px-2 py-0.5 rounded-full">ONLINE</span>
                    </div>
                    <p className="text-xs text-emerald-900 font-mono">Socket.IO Event Bus (Port 5000)</p>
                    <p className="text-[11px] text-emerald-800">Events: queue-update, lab-payment, payroll-disbursed</p>
                  </div>

                  <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-xs text-emerald-950">Security & Authentication</span>
                      <span className="bg-emerald-200 text-emerald-900 text-[10px] font-extrabold px-2 py-0.5 rounded-full">ACTIVE</span>
                    </div>
                    <p className="text-xs text-emerald-900 font-mono">JWT Bearer Auth + RBAC Middleware</p>
                    <p className="text-[11px] text-emerald-800">Immutable Audit Trail Logging Enabled</p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* ========================================================================= */}
      {/* MODAL 1: DISBURSE EMPLOYEE SALARY PAYROLL                                */}
      {/* ========================================================================= */}
      {showDisburseModal && (
        <div className="fixed inset-0 bg-deep-navy/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-border-gray space-y-5">
            <div className="flex justify-between items-center border-b border-border-gray pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-emerald-100 text-emerald-800 rounded-xl">
                  <Coins className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-deep-navy">Process Employee Salary Disbursement</h3>
                  <p className="text-xs text-muted-navy">Disburse monthly compensation and generate official payslip</p>
                </div>
              </div>
              <button onClick={() => setShowDisburseModal(false)} className="text-muted-navy hover:text-deep-navy font-bold">
                ✕
              </button>
            </div>

            <form onSubmit={handleDisbursePayroll} className="space-y-4 text-xs">
              {/* Employee Selection */}
              <div>
                <label className="block font-bold text-deep-navy mb-1">Select Hospital Employee *</label>
                <select
                  value={payrollForm.employeeId}
                  onChange={e => handleSelectStaffForPayroll(e.target.value)}
                  className="w-full p-2.5 bg-soft-gray border border-border-gray rounded-xl outline-none font-bold text-deep-navy text-xs"
                  required
                >
                  <option value="">-- Choose Staff Member --</option>
                  {users.map(u => (
                    <option key={u._id || (u as any).id} value={u._id || (u as any).id}>
                      {u.name} ({u.role.toUpperCase()}) — {u.department || 'General'}
                    </option>
                  ))}
                </select>
              </div>

              {/* Month and Payment Method */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-deep-navy mb-1">Payroll Month *</label>
                  <input
                    type="text"
                    value={payrollForm.month}
                    onChange={e => setPayrollForm({ ...payrollForm, month: e.target.value })}
                    className="w-full p-2.5 bg-soft-gray border border-border-gray rounded-xl outline-none font-bold text-deep-navy"
                    required
                  />
                </div>

                <div>
                  <label className="block font-bold text-deep-navy mb-1">Disbursement Channel</label>
                  <select
                    value={payrollForm.paymentMethod}
                    onChange={e => setPayrollForm({ ...payrollForm, paymentMethod: e.target.value })}
                    className="w-full p-2.5 bg-soft-gray border border-border-gray rounded-xl outline-none font-bold text-deep-navy"
                  >
                    <option value="Bank Transfer (CBE)">Bank Transfer (CBE)</option>
                    <option value="Telebirr Direct">Telebirr Direct</option>
                    <option value="Bank Transfer (Awash)">Bank Transfer (Awash)</option>
                    <option value="Cash Voucher">Cash Voucher</option>
                    <option value="Official Check">Official Check</option>
                  </select>
                </div>
              </div>

              {/* Compensation Breakdown Grid */}
              <div className="p-4 bg-soft-gray rounded-2xl border border-border-gray space-y-3">
                <span className="text-[10px] uppercase font-extrabold text-muted-navy block">Itemized Salary Breakdown (ETB)</span>
                
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-deep-navy mb-1">Base Monthly Salary *</label>
                    <input
                      type="number"
                      value={payrollForm.baseSalary}
                      onChange={e => setPayrollForm({ ...payrollForm, baseSalary: Number(e.target.value) })}
                      className="w-full p-2 bg-white border border-border-gray rounded-xl outline-none font-bold text-deep-navy"
                      required
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-deep-navy mb-1">Duty Allowances (+)</label>
                    <input
                      type="number"
                      value={payrollForm.allowances}
                      onChange={e => setPayrollForm({ ...payrollForm, allowances: Number(e.target.value) })}
                      className="w-full p-2 bg-white border border-border-gray rounded-xl outline-none font-bold text-emerald-700"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-deep-navy mb-1">Overtime / Bonus (+)</label>
                    <input
                      type="number"
                      value={payrollForm.bonus}
                      onChange={e => setPayrollForm({ ...payrollForm, bonus: Number(e.target.value) })}
                      className="w-full p-2 bg-white border border-border-gray rounded-xl outline-none font-bold text-emerald-700"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-deep-navy mb-1">Tax & Deductions (-)</label>
                    <input
                      type="number"
                      value={payrollForm.deductions}
                      onChange={e => setPayrollForm({ ...payrollForm, deductions: Number(e.target.value) })}
                      className="w-full p-2 bg-white border border-border-gray rounded-xl outline-none font-bold text-rose-700"
                    />
                  </div>
                </div>

                {/* Net Pay Calculation Banner */}
                <div className="p-3 bg-white rounded-xl border border-emerald-200 flex justify-between items-center mt-2 shadow-sm">
                  <div>
                    <span className="text-[10px] text-muted-navy font-bold uppercase block">Calculated Net Take-Home Pay</span>
                    <span className="text-lg font-extrabold text-emerald-900">{liveNetSalary.toLocaleString()} ETB</span>
                  </div>
                  <BadgeCheck className="w-6 h-6 text-emerald-600" />
                </div>
              </div>

              {/* Administrative Notes */}
              <div>
                <label className="block font-semibold text-deep-navy mb-1">Disbursement Remarks / Notes</label>
                <input
                  type="text"
                  value={payrollForm.notes}
                  onChange={e => setPayrollForm({ ...payrollForm, notes: e.target.value })}
                  placeholder="e.g. Approved monthly salary with night shift differential"
                  className="w-full p-2 bg-soft-gray border border-border-gray rounded-xl outline-none text-deep-navy font-medium"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-border-gray">
                <button
                  type="button"
                  onClick={() => setShowDisburseModal(false)}
                  className="px-4 py-2.5 border border-border-gray text-xs font-semibold rounded-xl text-deep-navy hover:bg-soft-gray"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingPayroll}
                  className="px-5 py-2.5 bg-emerald-700 text-white text-xs font-bold rounded-xl hover:bg-emerald-800 shadow-md transition-all flex items-center gap-1.5"
                >
                  <Send className="w-4 h-4" />
                  <span>{submittingPayroll ? 'Processing Transfer...' : 'Disburse & Complete Payment'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: OFFICIAL PRINTABLE EMPLOYEE PAYSLIP SLIP                         */}
      {/* ========================================================================= */}
      {showPayslipModal && selectedPayslip && (
        <div className="fixed inset-0 bg-deep-navy/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-border-gray space-y-5">
            {/* Payslip Header */}
            <div className="text-center border-b-2 border-deep-navy pb-4 space-y-1">
              <div className="flex items-center justify-center gap-2 text-deep-navy font-black text-lg tracking-wider">
                <Building2 className="w-6 h-6 text-soft-aqua" />
                <span>MEDICARE GENERAL HOSPITAL</span>
              </div>
              <p className="text-xs text-muted-navy font-medium">Official Employee Salary Compensation & Payslip</p>
              <div className="inline-block bg-slate-100 px-3 py-0.5 rounded-full border text-[11px] font-mono font-bold text-deep-navy">
                PAYSLIP REF: {selectedPayslip.payrollId} • {selectedPayslip.month}
              </div>
            </div>

            {/* Employee Profile info */}
            <div className="grid grid-cols-2 gap-2 text-xs bg-soft-gray p-3.5 rounded-xl border border-border-gray">
              <div>
                <span className="text-muted-navy block text-[10px]">Employee Name:</span>
                <strong className="text-deep-navy text-sm">{selectedPayslip.employeeName}</strong>
              </div>
              <div>
                <span className="text-muted-navy block text-[10px]">Clinical Role & Dept:</span>
                <strong className="text-deep-navy capitalize">{selectedPayslip.role} ({selectedPayslip.department})</strong>
              </div>
              <div>
                <span className="text-muted-navy block text-[10px]">Payment Channel:</span>
                <span className="font-semibold text-deep-navy">{selectedPayslip.paymentMethod}</span>
              </div>
              <div>
                <span className="text-muted-navy block text-[10px]">Bank / TX Reference:</span>
                <span className="font-mono font-bold text-deep-navy">{selectedPayslip.transactionReference}</span>
              </div>
            </div>

            {/* Itemized Financial Breakdown Table */}
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between py-1.5 border-b border-border-gray">
                <span className="text-muted-navy">1. Base Basic Salary:</span>
                <strong className="text-deep-navy">{selectedPayslip.baseSalary.toLocaleString()} ETB</strong>
              </div>
              <div className="flex justify-between py-1.5 border-b border-border-gray">
                <span className="text-muted-navy">2. Duty & Clinical Allowances:</span>
                <strong className="text-emerald-700">+{selectedPayslip.allowances.toLocaleString()} ETB</strong>
              </div>
              {selectedPayslip.bonus > 0 && (
                <div className="flex justify-between py-1.5 border-b border-border-gray">
                  <span className="text-muted-navy">3. Performance / Overtime Bonus:</span>
                  <strong className="text-emerald-700">+{selectedPayslip.bonus.toLocaleString()} ETB</strong>
                </div>
              )}
              <div className="flex justify-between py-1.5 border-b border-border-gray">
                <span className="text-muted-navy">4. Income Tax & Pension Deductions:</span>
                <strong className="text-rose-700">-{selectedPayslip.deductions.toLocaleString()} ETB</strong>
              </div>
              <div className="flex justify-between py-2.5 bg-emerald-50 px-3 rounded-xl border border-emerald-300 text-sm">
                <span className="font-extrabold text-emerald-950">TOTAL NET TAKE-HOME PAY:</span>
                <strong className="text-emerald-950 font-black text-base">{selectedPayslip.netSalary.toLocaleString()} ETB</strong>
              </div>
            </div>

            {/* Verification Hash & Signature Line */}
            <div className="pt-2 border-t border-border-gray flex justify-between items-end text-[10px] text-muted-navy">
              <div>
                <p>Disbursed By: <strong>{selectedPayslip.disbursedBy}</strong></p>
                <p className="font-mono">Date: {new Date(selectedPayslip.paymentDate).toLocaleString()}</p>
                <span className="text-emerald-700 font-extrabold">STATUS: PAID & AUDITED</span>
              </div>
              <div className="text-right border-t border-deep-navy pt-1 w-32">
                <span>Authorized Signature</span>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-border-gray">
              <button
                type="button"
                onClick={() => setShowPayslipModal(false)}
                className="px-4 py-2 text-xs border border-border-gray rounded-xl text-deep-navy hover:bg-soft-gray"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-5 py-2 bg-deep-navy text-soft-aqua font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-md"
              >
                <Printer className="w-4 h-4" />
                <span>Print Official Payslip</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 3: ADD NEW STAFF USER                                              */}
      {/* ========================================================================= */}
      {showAddUserModal && (
        <div className="fixed inset-0 bg-deep-navy/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-border-gray space-y-4">
            <div className="flex justify-between items-center border-b border-border-gray pb-3">
              <h3 className="text-sm font-bold text-deep-navy flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-emerald-600" />
                <span>Create Hospital Staff Account</span>
              </h3>
              <button onClick={() => setShowAddUserModal(false)} className="text-muted-navy font-bold">
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-deep-navy mb-1">Full Name *</label>
                <input
                  type="text"
                  placeholder="e.g. Dr. Hanna Tadesse"
                  value={userForm.name}
                  onChange={e => setUserForm({ ...userForm, name: e.target.value })}
                  className="w-full px-3 py-2 bg-soft-gray border border-border-gray rounded-xl outline-none font-bold text-deep-navy"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold text-deep-navy mb-1">Email Address *</label>
                <input
                  type="email"
                  placeholder="e.g. htadesse@medcare.com"
                  value={userForm.email}
                  onChange={e => setUserForm({ ...userForm, email: e.target.value })}
                  className="w-full px-3 py-2 bg-soft-gray border border-border-gray rounded-xl outline-none font-medium text-deep-navy"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold text-deep-navy mb-1">Temporary Password *</label>
                <input
                  type="password"
                  value={userForm.password}
                  onChange={e => setUserForm({ ...userForm, password: e.target.value })}
                  className="w-full px-3 py-2 bg-soft-gray border border-border-gray rounded-xl outline-none font-mono"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-deep-navy mb-1">Clinical Role</label>
                  <select
                    value={userForm.role}
                    onChange={e => setUserForm({ ...userForm, role: e.target.value as Role })}
                    className="w-full px-3 py-2 bg-soft-gray border border-border-gray rounded-xl outline-none capitalize font-bold text-deep-navy"
                  >
                    <option value="doctor">Doctor</option>
                    <option value="nurse">Nurse</option>
                    <option value="receptionist">Receptionist</option>
                    <option value="lab_tech">Lab Technician</option>
                    <option value="radiologist">Radiologist</option>
                    <option value="pharmacist">Pharmacist</option>
                    <option value="cashier">Cashier</option>
                    <option value="admin">Administrator</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-deep-navy mb-1">Department</label>
                  <input
                    type="text"
                    value={userForm.department}
                    onChange={e => setUserForm({ ...userForm, department: e.target.value })}
                    className="w-full px-3 py-2 bg-soft-gray border border-border-gray rounded-xl outline-none font-medium text-deep-navy"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-deep-navy mb-1">Phone Number</label>
                <input
                  type="text"
                  value={userForm.phone}
                  onChange={e => setUserForm({ ...userForm, phone: e.target.value })}
                  className="w-full px-3 py-2 bg-soft-gray border border-border-gray rounded-xl outline-none font-mono"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-border-gray">
                <button
                  type="button"
                  onClick={() => setShowAddUserModal(false)}
                  className="px-4 py-2 border border-border-gray text-xs font-semibold rounded-xl text-deep-navy hover:bg-soft-gray"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-deep-navy text-soft-aqua text-xs font-bold rounded-xl hover:bg-deep-navy/90 shadow-md transition-all"
                >
                  Create Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

// Internal icon component
const PlusIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
  </svg>
);

export default AdminDashboardPage;
