import React, { useState, useEffect, useMemo } from 'react';
import { getLabOrdersApi, submitLabResultsApi } from '../services/api';
import { LaboratoryOrder } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { useSocket } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';
import {
  TestTube,
  CheckCircle2,
  AlertTriangle,
  RotateCw,
  Lock,
  Printer,
  Search,
  Flame
} from 'lucide-react';

export const LaboratoryPage: React.FC = () => {
  const { socket } = useSocket();
  const { user } = useAuth();
  const [orders, setOrders] = useState<LaboratoryOrder[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<LaboratoryOrder | null>(null);
  const [activeTab, setActiveTab] = useState<'active' | 'completed'>('active');
  const [resultsForm, setResultsForm] = useState<Record<string, string>>({});
  const [flagsForm, setFlagsForm] = useState<Record<string, 'Normal' | 'High' | 'Low' | 'Positive' | 'Negative'>>({});
  const [comments, setComments] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showReportModal, setShowReportModal] = useState(false);
  const [selectedReportForPrint, setSelectedReportForPrint] = useState<LaboratoryOrder | null>(null);

  const fetchLabOrders = async (preferredOrderId?: string) => {
    try {
      setLoading(true);
      const res = await getLabOrdersApi();
      setOrders(res.data);

      const activeList = res.data.filter((o: LaboratoryOrder) => o.orderStatus !== 'COMPLETED');
      const completedList = res.data.filter((o: LaboratoryOrder) => o.orderStatus === 'COMPLETED');
      const currentList = activeTab === 'active' ? activeList : completedList;

      if (preferredOrderId) {
        const found = res.data.find((o: LaboratoryOrder) => o.orderId === preferredOrderId);
        if (found) {
          selectOrder(found);
          return;
        }
      }

      if (selectedOrder) {
        const current = res.data.find((o: LaboratoryOrder) => o.orderId === selectedOrder.orderId);
        if (current) {
          setSelectedOrder(current);
          return;
        }
      }

      if (currentList.length > 0) {
        selectOrder(currentList[0]);
      } else {
        setSelectedOrder(null);
      }
    } catch (err) {
      console.error('Fetch lab orders error:', err);
    } finally {
      setLoading(false);
    }
  };

  const selectOrder = (order: LaboratoryOrder) => {
    setSelectedOrder(order);
    const initialValues: Record<string, string> = {};
    const initialFlags: Record<string, any> = {};
    order.tests.forEach(t => {
      initialValues[t.testName] = t.resultValue || '';
      initialFlags[t.testName] = 'Normal';
    });
    setResultsForm(initialValues);
    setFlagsForm(initialFlags);
    setComments(order.comments || '');
  };

  useEffect(() => {
    fetchLabOrders();

    if (!socket) return;
    const handleSync = (data?: any) => {
      fetchLabOrders(data?.orderId);
    };

    socket.on('lab-order-new', handleSync);
    socket.on('lab-payment-confirmed', handleSync);
    socket.on('queue-update', handleSync);

    return () => {
      socket.off('lab-order-new', handleSync);
      socket.off('lab-payment-confirmed', handleSync);
      socket.off('queue-update', handleSync);
    };
  }, [socket, activeTab]);

  const handleSubmitResults = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;

    if (selectedOrder.paymentStatus !== 'PAID') {
      alert('⚠️ Cannot submit test results: The patient has not paid the laboratory examination fee at the Reception Desk.');
      return;
    }

    try {
      setSubmitting(true);
      const updatedTests = selectedOrder.tests.map(t => ({
        ...t,
        status: 'COMPLETED',
        resultValue: resultsForm[t.testName] || 'Normal range / Non-reactive'
      }));

      const res = await submitLabResultsApi(selectedOrder.orderId, {
        tests: updatedTests,
        comments
      });

      setSelectedReportForPrint(res.data);
      setShowReportModal(true);

      await fetchLabOrders();
    } catch (err: any) {
      console.error('Submit results error:', err);
      alert(err.response?.data?.message || 'Failed to submit lab results');
    } finally {
      setSubmitting(false);
    }
  };

  const activeOrders = useMemo(() => orders.filter(o => o.orderStatus !== 'COMPLETED'), [orders]);
  const completedOrders = useMemo(() => orders.filter(o => o.orderStatus === 'COMPLETED'), [orders]);
  const unpaidCount = useMemo(() => activeOrders.filter(o => o.paymentStatus !== 'PAID').length, [activeOrders]);
  const statCount = useMemo(() => activeOrders.filter(o => o.priority === 'STAT' || o.priority === 'Urgent').length, [activeOrders]);

  const displayedOrders = useMemo(() => {
    const list = activeTab === 'active' ? activeOrders : completedOrders;
    if (!searchQuery.trim()) return list;
    const q = searchQuery.toLowerCase();
    return list.filter(o =>
      o.patientName.toLowerCase().includes(q) ||
      o.orderId.toLowerCase().includes(q) ||
      (o.suspectedDisease || '').toLowerCase().includes(q) ||
      o.tests.some(t => t.testName.toLowerCase().includes(q))
    );
  }, [activeTab, activeOrders, completedOrders, searchQuery]);

  return (
    <div className="p-6 space-y-6">
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-border-gray flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-deep-navy flex items-center gap-2">
            <TestTube className="w-7 h-7 text-purple-700" />
            <span>Clinical Pathology & Laboratory Workstation</span>
          </h1>
          <p className="text-xs text-muted-navy mt-1">
            Specimen intake, Reception payment clearance, quantitative assay entry, and real-time diagnostic reporting to Doctor.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => fetchLabOrders()}
            className="px-4 py-2.5 bg-soft-gray hover:bg-border-gray text-deep-navy text-xs font-semibold rounded-xl transition-all border border-border-gray flex items-center gap-2 shadow-sm"
          >
            <RotateCw className="w-4 h-4" />
            <span>Refresh Queue</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-border-gray shadow-sm space-y-2">
          <div className="flex justify-between items-center text-xs font-bold text-purple-900 uppercase">
            <span>Active Test Queue</span>
            <TestTube className="w-4 h-4 text-purple-700" />
          </div>
          <div className="text-2xl font-extrabold text-purple-950">{activeOrders.length}</div>
          <div className="text-[11px] text-muted-navy">Assays awaiting examination</div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-border-gray shadow-sm space-y-2">
          <div className="flex justify-between items-center text-xs font-bold text-amber-800 uppercase">
            <span>Awaiting Reception Pay</span>
            <Lock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-extrabold text-amber-600">{unpaidCount}</div>
          <div className="text-[11px] text-muted-navy">Locked until cashier clearance</div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-border-gray shadow-sm space-y-2">
          <div className="flex justify-between items-center text-xs font-bold text-rose-800 uppercase">
            <span>STAT / Urgent Assays</span>
            <Flame className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-2xl font-extrabold text-rose-700">{statCount}</div>
          <div className="text-[11px] text-muted-navy">Priority emergency processing</div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-border-gray shadow-sm space-y-2">
          <div className="flex justify-between items-center text-xs font-bold text-emerald-800 uppercase">
            <span>Reports Published</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-700">{completedOrders.length}</div>
          <div className="text-[11px] text-muted-navy">Archived pathology records</div>
        </div>
      </div>

      <div className="flex items-center gap-3 border-b border-border-gray pb-2">
        <button
          onClick={() => {
            setActiveTab('active');
            if (activeOrders.length > 0) selectOrder(activeOrders[0]);
            else setSelectedOrder(null);
          }}
          className={`px-5 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
            activeTab === 'active'
              ? 'bg-purple-700 text-white shadow-sm'
              : 'bg-white text-muted-navy hover:bg-soft-gray border border-border-gray'
          }`}
        >
          <TestTube className="w-4 h-4" />
          <span>🧪 Active Specimens</span>
        </button>

        <button
          onClick={() => {
            setActiveTab('completed');
            if (completedOrders.length > 0) selectOrder(completedOrders[0]);
            else setSelectedOrder(null);
          }}
          className={`px-5 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
            activeTab === 'completed'
              ? 'bg-emerald-700 text-white shadow-sm'
              : 'bg-white text-muted-navy hover:bg-soft-gray border border-border-gray'
          }`}
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>✅ Completed Archive</span>
        </button>
      </div>

      {loading ? (
        <div className="bg-white p-12 text-center text-muted-navy rounded-2xl border border-border-gray shadow-sm">
          Loading laboratory orders...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-border-gray space-y-4">
            <div className="flex justify-between items-center border-b border-border-gray pb-2">
              <h2 className="text-xs font-bold text-deep-navy uppercase tracking-wider">
                {activeTab === 'active' ? 'Active Lab Specimens Queue' : 'Completed Pathology Reports'}
              </h2>
              <span className="bg-purple-100 text-purple-800 text-xs px-2.5 py-0.5 rounded-full font-bold">
                {displayedOrders.length}
              </span>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-muted-navy" />
              <input
                type="text"
                placeholder="Search patient, order ID, test..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-soft-gray border border-border-gray rounded-xl text-xs outline-none text-deep-navy font-medium"
              />
            </div>

            <div className="space-y-3 max-h-[600px] overflow-y-auto pr-1">
              {displayedOrders.length === 0 ? (
                <div className="text-center py-12 text-xs text-muted-navy bg-soft-gray rounded-xl">
                  {activeTab === 'active' 
                    ? '🎉 All active tests completed!' 
                    : 'No completed lab history recorded.'}
                </div>
              ) : (
                displayedOrders.map((ord) => {
                  const isSelected = selectedOrder?.orderId === ord.orderId;
                  const isPaid = ord.paymentStatus === 'PAID';
                  const isStat = ord.priority === 'STAT' || ord.priority === 'Urgent';
                  return (
                    <div
                      key={ord.orderId}
                      onClick={() => selectOrder(ord)}
                      className={`p-4 rounded-xl border transition-all cursor-pointer ${
                        isSelected
                          ? 'border-purple-600 bg-purple-50/50 shadow-sm ring-1 ring-purple-600'
                          : 'border-border-gray bg-white hover:bg-soft-gray/60'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-bold text-deep-navy">{ord.orderId}</span>
                        <div className="flex items-center gap-1.5">
                          {isStat && (
                            <span className="bg-rose-600 text-white text-[10px] font-extrabold px-2 py-0.5 rounded-full flex items-center gap-1">
                              <Flame className="w-3 h-3" />
                              <span>{ord.priority}</span>
                            </span>
                          )}
                          <StatusBadge status={ord.orderStatus} />
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              isPaid ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {isPaid ? 'PAID' : 'UNPAID'}
                          </span>
                        </div>
                      </div>
                      <p className="font-bold text-sm text-deep-navy mt-2">{ord.patientName}</p>
                      <div className="flex flex-wrap gap-1 mt-1 text-[11px]">
                        <span className="bg-purple-100 text-purple-800 px-2 py-0.5 rounded font-bold">
                          Specimen: {ord.sampleType || 'Blood'}
                        </span>
                        {ord.suspectedDisease && (
                          <span className="bg-blue-100 text-blue-800 px-2 py-0.5 rounded font-medium truncate max-w-[200px]">
                            {ord.suspectedDisease}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted-navy mt-1">Tests: {ord.tests.map(t => t.testName).join(', ')}</p>
                      <div className="flex justify-between items-center mt-2 pt-2 border-t border-border-gray/60 text-[11px]">
                        <span className="text-muted-navy">Ordering Dr: {ord.doctorName}</span>
                        <span className="font-bold text-deep-navy">{ord.totalPrice} ETB</span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="lg:col-span-2">
            {selectedOrder ? (
              <form onSubmit={handleSubmitResults} className="bg-white rounded-2xl p-6 shadow-sm border border-border-gray space-y-6">
                <div className="p-4 bg-soft-gray rounded-xl border border-border-gray flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-deep-navy bg-white px-2 py-0.5 rounded border">
                        {selectedOrder.orderId}
                      </span>
                      <span className="bg-purple-700 text-white px-2.5 py-0.5 rounded-full text-[11px] font-bold">
                        Specimen: {selectedOrder.sampleType || 'Blood'}
                      </span>
                      <StatusBadge status={selectedOrder.orderStatus} />
                      {selectedOrder.priority && (
                        <span className="bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-bold px-2 py-0.5 rounded">
                          Priority: {selectedOrder.priority}
                        </span>
                      )}
                    </div>
                    <h2 className="text-xl font-bold text-deep-navy mt-1.5">{selectedOrder.patientName}</h2>
                    <p className="text-xs text-muted-navy">
                      Target Pathology:{' '}
                      <strong className="text-purple-800">{selectedOrder.suspectedDisease || 'General Clinical Investigation'}</strong> • Doctor: {selectedOrder.doctorName}
                    </p>
                  </div>

                  <div className="text-right flex flex-col items-end gap-1.5">
                    <span className="text-xs text-muted-navy block">Examination Fee:</span>
                    <span className="text-lg font-extrabold text-deep-navy">{selectedOrder.totalPrice} ETB</span>
                    <div>
                      {selectedOrder.paymentStatus === 'PAID' ? (
                        <span className="inline-flex items-center gap-1 bg-emerald-100 text-emerald-800 text-xs font-bold px-2.5 py-1 rounded-lg">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Payment Verified</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 bg-rose-100 text-rose-800 text-xs font-bold px-2.5 py-1 rounded-lg">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>UNPAID (Pending)</span>
                        </span>
                      )}
                    </div>
                    {selectedOrder.orderStatus === 'COMPLETED' && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedReportForPrint(selectedOrder);
                          setShowReportModal(true);
                        }}
                        className="mt-1 px-3 py-1.5 bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-sm transition-all"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Print Diagnostic Report</span>
                      </button>
                    )}
                  </div>
                </div>

                {selectedOrder.paymentStatus !== 'PAID' && (
                  <div className="p-4 bg-amber-50 border-2 border-amber-300 rounded-2xl flex items-start gap-3 shadow-sm">
                    <AlertTriangle className="w-6 h-6 text-amber-600 mt-0.5" />
                    <div>
                      <h4 className="text-xs font-bold text-amber-950 uppercase">Payment Pending at Reception</h4>
                      <p className="text-xs text-amber-900 mt-1">Laboratory procedures are currently locked. Once the payment is cleared by the cashier, this window will automatically enable.</p>
                    </div>
                  </div>
                )}

                <div className={`space-y-4 ${selectedOrder.paymentStatus === 'UNPAID' ? 'opacity-60 pointer-events-none' : ''}`}>
                  <div className="flex justify-between items-center">
                    <h3 className="text-xs font-bold text-deep-navy uppercase tracking-wider">
                      Test Results Entry ({selectedOrder.tests.length} tests)
                    </h3>
                  </div>

                  {selectedOrder.tests.map((test) => (
                    <div key={test.testName} className="p-4 bg-soft-gray border border-border-gray rounded-xl space-y-2">
                      <div className="flex justify-between items-center">
                        <span className="font-bold text-xs text-deep-navy">{test.testName}</span>
                        <span className="text-[11px] text-muted-navy font-medium bg-white px-2 py-0.5 rounded border">
                          Ref Range: {test.referenceRange || 'Standard normal range'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                        <input
                          type="text"
                          required
                          disabled={selectedOrder.paymentStatus === 'UNPAID' || selectedOrder.orderStatus === 'COMPLETED'}
                          placeholder="Measured value..."
                          value={resultsForm[test.testName] || ''}
                          onChange={(e) => setResultsForm({ ...resultsForm, [test.testName]: e.target.value })}
                          className="sm:col-span-3 p-2.5 bg-white border border-border-gray rounded-xl text-xs font-bold text-deep-navy outline-none"
                        />

                        <select
                          disabled={selectedOrder.paymentStatus === 'UNPAID' || selectedOrder.orderStatus === 'COMPLETED'}
                          value={flagsForm[test.testName] || 'Normal'}
                          onChange={(e) => setFlagsForm({ ...flagsForm, [test.testName]: e.target.value as any })}
                          className="p-2.5 bg-white border border-border-gray rounded-xl text-xs font-bold text-deep-navy outline-none"
                        >
                          <option value="Normal">🟢 Normal</option>
                          <option value="High">🔴 High</option>
                          <option value="Low">🟡 Low</option>
                          <option value="Positive">🚨 Reactive</option>
                          <option value="Negative">✅ Non-Reactive</option>
                        </select>
                      </div>
                    </div>
                  ))}
                </div>

                <div className={selectedOrder.paymentStatus === 'UNPAID' ? 'opacity-60 pointer-events-none' : ''}>
                  <label className="block text-xs font-bold text-deep-navy mb-1">Technician Remarks</label>
                  <textarea
                    rows={3}
                    disabled={selectedOrder.paymentStatus === 'UNPAID' || selectedOrder.orderStatus === 'COMPLETED'}
                    value={comments}
                    onChange={(e) => setComments(e.target.value)}
                    placeholder="Enter observations..."
                    className="w-full p-3 bg-soft-gray border border-border-gray rounded-xl text-xs text-deep-navy outline-none"
                  />
                </div>

                {selectedOrder.orderStatus !== 'COMPLETED' && (
                  <div className="p-4 bg-soft-gray rounded-xl flex items-center justify-between border border-border-gray">
                    <span className="text-xs text-muted-navy">Submitting publishes official diagnostic report.</span>
                    <button
                      type="submit"
                      disabled={selectedOrder.paymentStatus === 'UNPAID' || submitting}
                      className="bg-purple-700 text-white hover:bg-purple-800 disabled:bg-gray-400 font-bold text-xs px-6 py-3 rounded-xl shadow-md transition-all flex items-center gap-2"
                    >
                      <CheckCircle2 className="w-4 h-4 text-purple-200" />
                      <span>{submitting ? 'Publishing Report...' : 'Submit Results'}</span>
                    </button>
                  </div>
                )}
              </form>
            ) : (
              <div className="bg-white rounded-2xl p-12 text-center shadow-sm border border-border-gray space-y-3">
                <TestTube className="w-12 h-12 text-purple-300 mx-auto" />
                <h3 className="text-lg font-bold text-deep-navy">No Order Selected</h3>
              </div>
            )}
          </div>
        </div>
      )}

      {showReportModal && selectedReportForPrint && (
        <div className="fixed inset-0 bg-deep-navy/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-xl w-full shadow-xl border border-border-gray overflow-hidden">
            <div className="p-4 bg-purple-950 text-white flex justify-between items-center">
              <span className="font-bold text-sm flex items-center gap-2">Diagnostic Pathology Report</span>
              <button onClick={() => setShowReportModal(false)} className="text-purple-200 font-bold">✕</button>
            </div>
            <div className="p-6 space-y-4 text-xs max-h-[80vh] overflow-y-auto">
              <div className="text-center border-b pb-3">
                <h2 className="font-extrabold text-base">LABORATORY REPORT</h2>
                <p className="font-mono text-purple-900">{selectedReportForPrint.orderId}</p>
              </div>
              <div className="grid grid-cols-2 gap-2 bg-soft-gray p-3 rounded-xl">
                <div>Patient: <strong>{selectedReportForPrint.patientName}</strong></div>
                <div>Doctor: <strong>{selectedReportForPrint.doctorName}</strong></div>
              </div>
              <table className="w-full text-left">
                <thead><tr className="bg-soft-gray border-b text-xs"><th className="p-2">Test</th><th className="p-2">Value</th></tr></thead>
                <tbody>{selectedReportForPrint.tests.map((t, idx) => (
                  <tr key={idx} className="border-b"><td className="p-2 font-bold">{t.testName}</td><td className="p-2 font-mono">{t.resultValue}</td></tr>
                ))}</tbody>
              </table>
              <div className="flex justify-end pt-2">
                <button onClick={() => window.print()} className="bg-purple-800 text-white px-5 py-2.5 rounded-xl text-xs flex items-center gap-1.5">
                  <Printer className="w-4 h-4" /> Print
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default LaboratoryPage;
