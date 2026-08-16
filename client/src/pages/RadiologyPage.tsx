import React, { useState, useEffect } from 'react';
import { getRadiologyOrdersApi, submitRadiologyReportApi, payRadiologyOrderApi } from '../services/api';
import { RadiologyOrder } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { useSocket } from '../context/SocketContext';
import { Disc, CheckCircle2, ZoomIn, Layers, CreditCard, DollarSign, AlertCircle, RotateCw, Lock } from 'lucide-react';

export const RadiologyPage: React.FC = () => {
  const { socket } = useSocket();
  const [orders, setOrders] = useState<RadiologyOrder[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<RadiologyOrder | null>(null);
  const [tabFilter, setTabFilter] = useState<'ACTIVE' | 'COMPLETED'>('ACTIVE');
  const [loading, setLoading] = useState(true);
  const [isPublishing, setIsPublishing] = useState(false);

  const [findings, setFindings] = useState('Lungs show clear lung fields without focal consolidation, pneumothorax, or pleural effusion.');
  const [impression, setImpression] = useState('No acute parenchymal infiltrate. Normal chest PA view.');

  const fetchRadiologyOrders = async (preferredId?: string) => {
    try {
      const res = await getRadiologyOrdersApi();
      setOrders(res.data);

      const activeList = res.data.filter((o: RadiologyOrder) => o.orderStatus !== 'COMPLETED');
      const targetList = tabFilter === 'ACTIVE' ? activeList : res.data.filter((o: RadiologyOrder) => o.orderStatus === 'COMPLETED');

      if (preferredId) {
        const found = res.data.find((o: RadiologyOrder) => o.orderId === preferredId);
        if (found) {
          selectOrder(found);
          return;
        }
      }

      if (targetList.length > 0) {
        if (!selectedOrder || !targetList.some((o: RadiologyOrder) => o.orderId === selectedOrder.orderId)) {
          selectOrder(targetList[0]);
        } else {
          const current = res.data.find((o: RadiologyOrder) => o.orderId === selectedOrder.orderId);
          if (current) setSelectedOrder(current);
        }
      } else {
        setSelectedOrder(null);
      }
    } catch (err) {
      console.error('Fetch radiology orders error:', err);
    } finally {
      setLoading(false);
    }
  };

  const selectOrder = (ord: RadiologyOrder) => {
    setSelectedOrder(ord);
    setFindings(ord.findings || 'Lungs show clear lung fields without focal consolidation, pneumothorax, or pleural effusion.');
    setImpression(ord.impression || 'No acute parenchymal infiltrate. Normal scan.');
  };

  useEffect(() => {
    fetchRadiologyOrders();

    if (!socket) return;
    const handleSync = () => {
      fetchRadiologyOrders();
    };

    socket.on('radiology-order-new', handleSync);
    socket.on('radiology-payment-confirmed', handleSync);
    socket.on('queue-update', handleSync);

    return () => {
      socket.off('radiology-order-new', handleSync);
      socket.off('radiology-payment-confirmed', handleSync);
      socket.off('queue-update', handleSync);
    };
  }, [socket, tabFilter]);

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;

    if (selectedOrder.paymentStatus !== 'PAID') {
      alert(`⚠️ Cannot publish radiology report! Patient must settle the ${selectedOrder.price} ETB examination fee at Reception / Billing Cashier Desk first.`);
      return;
    }

    try {
      setIsPublishing(true);
      await submitRadiologyReportApi(selectedOrder.orderId, {
        findings,
        impression,
        imageUrl: selectedOrder.imageUrl || 'https://images.unsplash.com/photo-1516549655169-df83a0774514?auto=format&fit=crop&w=800&q=80'
      });

      alert(`✅ Radiology Report for ${selectedOrder.patientName} (${selectedOrder.modality} - ${selectedOrder.bodyPart}) published successfully!\n\nOrder has been removed from the active queue and routed to Doctor Consultation for review.`);
      
      const res = await getRadiologyOrdersApi();
      setOrders(res.data);
      const remainingActive = res.data.filter((o: RadiologyOrder) => o.orderStatus !== 'COMPLETED');
      if (remainingActive.length > 0) {
        selectOrder(remainingActive[0]);
      } else {
        setSelectedOrder(null);
      }
    } catch (err) {
      console.error('Submit report error:', err);
      alert('Failed to submit radiology report.');
    } finally {
      setIsPublishing(false);
    }
  };

  const activeOrders = orders.filter(o => o.orderStatus !== 'COMPLETED');
  const completedOrders = orders.filter(o => o.orderStatus === 'COMPLETED');
  const displayOrders = tabFilter === 'ACTIVE' ? activeOrders : completedOrders;

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-border-gray flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-deep-navy flex items-center gap-2">
            <Disc className="w-6 h-6 text-soft-aqua" />
            <span>Radiology & Diagnostic Imaging Workstation</span>
          </h1>
          <p className="text-xs text-muted-navy mt-1">
            Verify payment, execute imaging scans (X-Ray, Ultrasound, CT, MRI, ECG), and publish diagnostic reports.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-deep-navy bg-soft-aqua/20 px-3.5 py-1.5 rounded-xl border border-soft-aqua">
            Active Scans: {activeOrders.length}
          </span>
        </div>
      </div>

      {/* WORKLIST TAB SWITCHER */}
      <div className="flex gap-2 border-b border-border-gray pb-2">
        <button
          onClick={() => {
            setTabFilter('ACTIVE');
            if (activeOrders.length > 0) selectOrder(activeOrders[0]);
            else setSelectedOrder(null);
          }}
          className={`px-4 py-2 text-xs font-bold rounded-xl transition-all flex items-center gap-2 ${
            tabFilter === 'ACTIVE'
              ? 'bg-deep-navy text-white shadow-sm'
              : 'bg-soft-gray text-muted-navy hover:text-deep-navy'
          }`}
        >
          <Disc className="w-4 h-4 text-soft-aqua" />
          <span>🩻 Active Imaging Worklist ({activeOrders.length})</span>
        </button>

        <button
          onClick={() => {
            setTabFilter('COMPLETED');
            if (completedOrders.length > 0) selectOrder(completedOrders[0]);
            else setSelectedOrder(null);
          }}
          className={`px-4 py-2 text-xs font-bold rounded-xl transition-all flex items-center gap-2 ${
            tabFilter === 'COMPLETED'
              ? 'bg-emerald-700 text-white shadow-sm'
              : 'bg-soft-gray text-muted-navy hover:text-deep-navy'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>✅ Completed Scan Archive ({completedOrders.length})</span>
        </button>
      </div>

      {loading ? (
        <div className="bg-white p-12 text-center text-muted-navy rounded-2xl border border-border-gray shadow-sm">
          Loading radiology requests...
        </div>
      ) : (
        /* Layout */
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: Radiology Queue */}
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-border-gray space-y-4">
            <h2 className="text-sm font-bold text-deep-navy uppercase tracking-wider border-b border-border-gray pb-2 flex justify-between items-center">
              <span>{tabFilter === 'ACTIVE' ? 'Pending Scans' : 'Archive'}</span>
              <span className="bg-indigo-100 text-indigo-800 text-xs px-2.5 py-0.5 rounded-full font-bold">
                {displayOrders.length}
              </span>
            </h2>

            <div className="space-y-3 max-h-[550px] overflow-y-auto">
              {displayOrders.length === 0 ? (
                <div className="text-center py-10 text-xs text-muted-navy">
                  {tabFilter === 'ACTIVE' ? 'No pending imaging requests in queue.' : 'No completed scan records.'}
                </div>
              ) : (
                displayOrders.map((ord) => {
                  const isSelected = selectedOrder?.orderId === ord.orderId;
                  const isPaid = ord.paymentStatus === 'PAID';
                  return (
                    <div
                      key={ord.orderId}
                      onClick={() => selectOrder(ord)}
                      className={`p-4 rounded-xl border transition-all cursor-pointer ${
                        isSelected
                          ? 'border-soft-aqua bg-soft-aqua/10 shadow-sm'
                          : 'border-border-gray bg-white hover:bg-soft-gray/60'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-bold text-deep-navy">{ord.orderId}</span>
                        <div className="flex items-center gap-1.5">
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
                      <p className="text-xs text-muted-navy mt-0.5">{ord.modality} • {ord.bodyPart}</p>
                      <div className="flex justify-between items-center mt-2 pt-2 border-t border-border-gray/60 text-[11px]">
                        <span className="text-muted-navy">Doctor: {ord.doctorName}</span>
                        <span className="font-bold text-deep-navy">{ord.price} ETB</span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Column: Imaging Viewer & Report Editor */}
          <div className="lg:col-span-2">
            {selectedOrder ? (
              <form onSubmit={handleSubmitReport} className="bg-white rounded-2xl p-6 shadow-sm border border-border-gray space-y-6">
                {/* Header Banner */}
                <div className="p-4 bg-soft-gray rounded-xl border border-border-gray flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-deep-navy bg-white px-2 py-0.5 rounded border">
                        {selectedOrder.orderId}
                      </span>
                      <span className="text-xs font-bold text-deep-navy bg-soft-aqua px-2.5 py-0.5 rounded-full">
                        {selectedOrder.modality} — {selectedOrder.bodyPart}
                      </span>
                      <StatusBadge status={selectedOrder.orderStatus} />
                    </div>
                    <h2 className="text-xl font-bold text-deep-navy mt-1">{selectedOrder.patientName}</h2>
                    <p className="text-xs text-muted-navy">Ordered by {selectedOrder.doctorName} • Visit: {selectedOrder.visitId}</p>
                  </div>

                  <div className="text-right">
                    <span className="text-xs text-muted-navy font-semibold block">Scan Examination Fee</span>
                    <span className="text-lg font-bold text-deep-navy">{selectedOrder.price} ETB</span>
                  </div>
                </div>

                {/* PAYMENT WARNING BANNER IF UNPAID (RECEPTION-ONLY SETTLEMENT) */}
                {selectedOrder.paymentStatus !== 'PAID' ? (
                  <div className="p-4 bg-amber-50 border-2 border-amber-300 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-xl bg-amber-200 text-amber-900 flex items-center justify-center shrink-0">
                        <Lock className="w-5 h-5 text-amber-800" />
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-amber-950 uppercase flex items-center gap-2">
                          <span>💳 Radiology Imaging Fee Pending at Reception Desk</span>
                          <span className="bg-amber-200 text-amber-900 text-[10px] px-2 py-0.2 rounded-full font-extrabold">
                            {selectedOrder.price} ETB Due
                          </span>
                        </h4>
                        <p className="text-xs text-amber-900 mt-1 leading-relaxed">
                          Hospital billing policy requires the patient to pay this bill at the <strong>Reception / Cashier Desk</strong> before imaging scan examination can begin. As soon as payment is confirmed at Reception, this workstation will automatically unlock in real-time.
                        </p>
                      </div>
                    </div>

                    <div className="px-3.5 py-2 bg-amber-100/80 border border-amber-300 rounded-xl text-center shrink-0">
                      <span className="text-[10px] font-bold text-amber-800 uppercase block">Pay Bill At</span>
                      <span className="text-xs font-extrabold text-amber-950">Reception Desk</span>
                    </div>
                  </div>
                ) : (
                  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2 text-emerald-800 text-xs font-semibold">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>✅ Examination Fee Paid at Reception Counter — Scan Examination Unlocked</span>
                  </div>
                )}

                {/* DICOM / Imaging Viewer Simulator */}
                <div className={`bg-slate-900 rounded-2xl p-4 text-white space-y-3 relative overflow-hidden border border-slate-800 shadow-inner ${selectedOrder.paymentStatus !== 'PAID' && tabFilter === 'ACTIVE' ? 'opacity-50 pointer-events-none' : ''}`}>
                  <div className="flex justify-between items-center border-b border-slate-800 pb-2 text-xs">
                    <span className="font-mono text-soft-aqua">VIEWER 1.0 — {selectedOrder.modality} [{selectedOrder.bodyPart}]</span>
                    <div className="flex gap-3 text-slate-400">
                      <span className="flex items-center gap-1 cursor-pointer hover:text-white"><ZoomIn className="w-3.5 h-3.5" /> <span>Zoom</span></span>
                      <span className="flex items-center gap-1 cursor-pointer hover:text-white"><Layers className="w-3.5 h-3.5" /> <span>Contrast</span></span>
                    </div>
                  </div>

                  <div className="h-64 rounded-xl overflow-hidden bg-black flex items-center justify-center relative">
                    <img
                      src={selectedOrder.imageUrl || 'https://images.unsplash.com/photo-1516549655169-df83a0774514?auto=format&fit=crop&w=800&q=80'}
                      alt="Radiology Scan"
                      className="max-h-full max-w-full object-contain filter contrast-125"
                    />
                    <div className="absolute top-2 left-2 text-[10px] font-mono bg-black/60 px-2 py-1 rounded text-emerald-400">
                      PATIENT: {selectedOrder.patientName} | SCAN DATE: {selectedOrder.completedAt ? new Date(selectedOrder.completedAt).toLocaleDateString() : new Date().toLocaleDateString()}
                    </div>
                  </div>
                </div>

                {/* Findings Input */}
                <div>
                  <label className="block text-xs font-bold text-deep-navy mb-1">Detailed Radiologist Findings *</label>
                  <textarea
                    rows={3}
                    required
                    disabled={selectedOrder.paymentStatus !== 'PAID' && tabFilter === 'ACTIVE'}
                    value={findings}
                    onChange={(e) => setFindings(e.target.value)}
                    placeholder="Enter anatomical observations, opacity, density, margins, consolidation, fracture lines..."
                    className="w-full p-3 bg-soft-gray border border-border-gray rounded-xl text-xs text-deep-navy outline-none disabled:bg-gray-100 disabled:cursor-not-allowed"
                  />
                </div>

                {/* Impression Input */}
                <div>
                  <label className="block text-xs font-bold text-deep-navy mb-1">Diagnostic Impression & Clinical Conclusion *</label>
                  <textarea
                    rows={2}
                    required
                    disabled={selectedOrder.paymentStatus !== 'PAID' && tabFilter === 'ACTIVE'}
                    value={impression}
                    onChange={(e) => setImpression(e.target.value)}
                    placeholder="Enter concise diagnostic conclusion (e.g. Normal PA chest view, Acute lobar pneumonia in right lower lobe, No acute fracture)..."
                    className="w-full p-3 bg-soft-gray border border-border-gray rounded-xl text-xs text-deep-navy font-bold outline-none disabled:bg-gray-100 disabled:cursor-not-allowed"
                  />
                </div>

                {/* Action Submit */}
                <div className="p-4 bg-soft-gray rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-border-gray">
                  <span className="text-xs text-muted-navy">
                    {tabFilter === 'ACTIVE'
                      ? 'Publishing removes scan from active queue and notifies the doctor'
                      : `Completed on ${selectedOrder.completedAt ? new Date(selectedOrder.completedAt).toLocaleString() : 'N/A'} by ${selectedOrder.radiologistName || 'Radiologist'}`}
                  </span>
                  {tabFilter === 'ACTIVE' && (
                    <button
                      type="submit"
                      disabled={selectedOrder.paymentStatus !== 'PAID' || isPublishing}
                      className="bg-deep-navy text-white hover:bg-deep-navy/90 disabled:bg-gray-300 disabled:cursor-not-allowed font-bold text-xs px-6 py-2.5 rounded-xl shadow-md transition-all flex items-center justify-center gap-2"
                    >
                      <CheckCircle2 className="w-4 h-4 text-soft-aqua" />
                      <span>{isPublishing ? 'Publishing Report...' : 'Publish Validated Radiology Report'}</span>
                    </button>
                  )}
                </div>
              </form>
            ) : (
              <div className="bg-white rounded-2xl p-12 text-center shadow-sm border border-border-gray space-y-3">
                <Disc className="w-12 h-12 text-soft-aqua mx-auto" />
                <h3 className="text-lg font-bold text-deep-navy">No Radiology Order Selected</h3>
                <p className="text-xs text-muted-navy max-w-sm mx-auto">
                  Select an imaging request from the list to view DICOM scan and publish findings.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default RadiologyPage;
