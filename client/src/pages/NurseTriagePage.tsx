import React, { useState, useEffect, useMemo } from 'react';
import { getQueueApi, recordVitalsApi } from '../services/api';
import { Visit } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { useSocket } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';
import { 
  Activity, 
  Thermometer, 
  Heart, 
  Scale, 
  ArrowRight, 
  RotateCw, 
  Droplets,
  Printer,
  Search,
  CheckCircle2,
  AlertTriangle,
  Flame,
  Clock,
  UserCheck
} from 'lucide-react';

export const NurseTriagePage: React.FC = () => {
  const { socket } = useSocket();
  const { user } = useAuth();
  const [queue, setQueue] = useState<Visit[]>([]);
  const [selectedVisit, setSelectedVisit] = useState<Visit | null>(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showSlipModal, setShowSlipModal] = useState(false);

  // Vitals Form State
  const [vitalsForm, setVitalsForm] = useState({
    temperature: 37.0,
    weight: 70,
    height: 1.70,
    bpSystolic: 120,
    bpDiastolic: 80,
    pulse: 76,
    spO2: 98,
    respRate: 16,
    painScore: 2,
    glucose: 95,
    bloodGroup: 'O+',
    notes: 'Patient alert and oriented x3. Ambulatory with mild discomfort.'
  });

  // Calculate BMI dynamically: W / H^2
  const bmi = useMemo(() => {
    if (!vitalsForm.height || vitalsForm.height <= 0) return 0;
    return Number((vitalsForm.weight / (vitalsForm.height * vitalsForm.height)).toFixed(1));
  }, [vitalsForm.weight, vitalsForm.height]);

  let bmiCategory = { label: 'Normal Weight', color: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
  if (bmi < 18.5) bmiCategory = { label: 'Underweight', color: 'bg-amber-100 text-amber-800 border-amber-200' };
  else if (bmi >= 25 && bmi < 30) bmiCategory = { label: 'Overweight', color: 'bg-amber-100 text-amber-800 border-amber-200' };
  else if (bmi >= 30) bmiCategory = { label: 'Obese (Class I)', color: 'bg-rose-100 text-rose-800 border-rose-200' };

  const fetchTriageQueue = async () => {
    setLoading(true);
    try {
      const res = await getQueueApi(undefined, 'WAITING_TRIAGE');
      setQueue(res.data);
      if (res.data.length > 0 && !selectedVisit) {
        selectVisit(res.data[0]);
      } else if (selectedVisit) {
        const found = res.data.find((v: Visit) => v.visitId === selectedVisit.visitId);
        if (found) setSelectedVisit(found);
      }
    } catch (err) {
      console.error('Fetch queue error:', err);
    } finally {
      setLoading(false);
    }
  };

  const selectVisit = (v: Visit) => {
    setSelectedVisit(v);
    setVitalsForm({
      temperature: 37.0,
      weight: 70,
      height: 1.70,
      bpSystolic: 120,
      bpDiastolic: 80,
      pulse: 76,
      spO2: 98,
      respRate: 16,
      painScore: 2,
      glucose: 95,
      bloodGroup: (v as any).patient?.bloodGroup && (v as any).patient.bloodGroup !== 'Pending Triage' ? (v as any).patient.bloodGroup : 'O+',
      notes: `Vitals recorded for ${v.patientName}. Reason: ${v.reasonForVisit}.`
    });
  };

  useEffect(() => {
    fetchTriageQueue();

    if (!socket) return;
    const handleSync = () => {
      fetchTriageQueue();
    };

    socket.on('queue-update', handleSync);
    return () => {
      socket.off('queue-update', handleSync);
    };
  }, [socket]);

  const handleSubmitVitals = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVisit) return;

    try {
      setSubmitting(true);
      await recordVitalsApi({
        visitId: selectedVisit.visitId,
        patientId: selectedVisit.patientId,
        ...vitalsForm
      });

      setShowSlipModal(true);
      fetchTriageQueue();
    } catch (err) {
      console.error('Submit vitals error:', err);
      alert('Failed to record vitals');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredQueue = useMemo(() => {
    if (!searchQuery.trim()) return queue;
    const q = searchQuery.toLowerCase();
    return queue.filter(v =>
      v.patientName.toLowerCase().includes(q) ||
      v.visitId.toLowerCase().includes(q) ||
      v.queueToken.toLowerCase().includes(q) ||
      (v.department || '').toLowerCase().includes(q)
    );
  }, [queue, searchQuery]);

  return (
    <div className="p-6 space-y-6">
      {/* Page Header */}
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-border-gray flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-deep-navy flex items-center gap-2">
            <Activity className="w-7 h-7 text-emerald-600" />
            <span>Nurse Triage & Vital Signs Station</span>
          </h1>
          <p className="text-xs text-muted-navy mt-1">
            Clinical vitals recording, ABO blood type assignment, BMI auto-calculation, and patient dispatch to Doctor consultation.
          </p>
        </div>
        <button
          onClick={fetchTriageQueue}
          className="px-4 py-2.5 bg-soft-gray hover:bg-border-gray text-deep-navy text-xs font-semibold rounded-xl transition-all border border-border-gray flex items-center gap-2 shadow-sm shrink-0"
        >
          <RotateCw className="w-4 h-4" />
          <span>Refresh Queue ({queue.length})</span>
        </button>
      </div>

      {loading ? (
        <div className="bg-white p-12 text-center text-muted-navy rounded-2xl border border-border-gray shadow-sm">
          Loading triage queue...
        </div>
      ) : (
        /* Layout Grid */
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: Triage Waiting Queue */}
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-border-gray space-y-4">
            <div className="flex justify-between items-center border-b border-border-gray pb-2">
              <h2 className="text-xs font-bold text-deep-navy uppercase tracking-wider">
                Waiting for Triage
              </h2>
              <span className="bg-amber-100 text-amber-800 text-xs px-2.5 py-0.5 rounded-full font-bold">
                {filteredQueue.length} Patients
              </span>
            </div>

            {/* Queue Search Filter */}
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-muted-navy" />
              <input
                type="text"
                placeholder="Search patient, token, department..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-soft-gray border border-border-gray rounded-xl text-xs outline-none text-deep-navy font-medium"
              />
            </div>

            <div className="space-y-3 max-h-[550px] overflow-y-auto pr-1">
              {filteredQueue.length === 0 ? (
                <div className="text-center py-12 text-xs text-muted-navy space-y-2">
                  <Activity className="w-8 h-8 mx-auto text-gray-300" />
                  <p>No patients waiting for triage at present.</p>
                </div>
              ) : (
                filteredQueue.map((v) => {
                  const isSelected = selectedVisit?.visitId === v.visitId;
                  return (
                    <div
                      key={v.visitId}
                      onClick={() => selectVisit(v)}
                      className={`p-4 rounded-xl border transition-all cursor-pointer ${
                        isSelected
                          ? 'border-emerald-600 bg-emerald-50/50 shadow-sm ring-1 ring-emerald-600'
                          : 'border-border-gray bg-white hover:bg-soft-gray/60'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="bg-deep-navy text-soft-aqua text-xs font-mono font-bold px-2 py-0.5 rounded">
                          Token: {v.queueToken}
                        </span>
                        <StatusBadge status={v.status} />
                      </div>
                      <p className="font-bold text-sm text-deep-navy mt-2">{v.patientName}</p>
                      <p className="text-xs text-muted-navy mt-0.5">
                        {v.department} • <span className="font-medium text-deep-navy">{v.reasonForVisit}</span>
                      </p>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Column: Vitals Recording Workspace */}
          <div className="lg:col-span-2">
            {selectedVisit ? (
              <form onSubmit={handleSubmitVitals} className="bg-white rounded-2xl p-6 shadow-sm border border-border-gray space-y-6">
                {/* Header info */}
                <div className="p-4 bg-soft-gray rounded-xl border border-border-gray flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-deep-navy bg-white px-2 py-0.5 rounded border border-border-gray">
                        {selectedVisit.visitId}
                      </span>
                      <span className="text-xs font-bold text-deep-navy bg-soft-aqua px-2.5 py-0.5 rounded-full">
                        Queue Token: {selectedVisit.queueToken}
                      </span>
                      <span className="bg-purple-100 text-purple-900 text-xs font-bold px-2 py-0.5 rounded">
                        Dept: {selectedVisit.department}
                      </span>
                    </div>
                    <h2 className="text-xl font-bold text-deep-navy mt-1.5">{selectedVisit.patientName}</h2>
                    <p className="text-xs text-muted-navy">Reason for Visit: <strong className="text-deep-navy">{selectedVisit.reasonForVisit}</strong></p>
                  </div>

                  {/* Auto Calculated BMI Badge */}
                  <div className="p-3 bg-white rounded-xl border border-border-gray text-center min-w-[140px] shadow-sm">
                    <p className="text-[10px] uppercase font-bold text-muted-navy">Auto BMI Calculation</p>
                    <p className="text-xl font-extrabold text-deep-navy leading-none mt-1">{bmi} <span className="text-xs font-normal text-muted-navy">kg/m²</span></p>
                    <span className={`inline-block mt-1 text-[10px] font-bold px-2 py-0.5 rounded border ${bmiCategory.color}`}>
                      {bmiCategory.label}
                    </span>
                  </div>
                </div>

                {/* Vitals Form Controls Grid */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Temperature */}
                  <div className="p-3.5 bg-soft-gray rounded-xl border border-border-gray space-y-1">
                    <label className="text-xs font-bold text-deep-navy flex items-center gap-1.5">
                      <Thermometer className="w-4 h-4 text-rose-600" />
                      <span>Temperature (°C) *</span>
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      required
                      value={vitalsForm.temperature}
                      onChange={(e) => setVitalsForm({ ...vitalsForm, temperature: Number(e.target.value) })}
                      className="w-full p-2.5 bg-white border border-border-gray rounded-xl text-sm font-bold text-deep-navy outline-none"
                    />
                    <p className="text-[10px] text-muted-navy">Normal: 36.5°C - 37.5°C</p>
                  </div>

                  {/* Weight */}
                  <div className="p-3.5 bg-soft-gray rounded-xl border border-border-gray space-y-1">
                    <label className="text-xs font-bold text-deep-navy flex items-center gap-1.5">
                      <Scale className="w-4 h-4 text-deep-navy" />
                      <span>Weight (kg) *</span>
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      required
                      value={vitalsForm.weight}
                      onChange={(e) => setVitalsForm({ ...vitalsForm, weight: Number(e.target.value) })}
                      className="w-full p-2.5 bg-white border border-border-gray rounded-xl text-sm font-bold text-deep-navy outline-none"
                    />
                  </div>

                  {/* Height */}
                  <div className="p-3.5 bg-soft-gray rounded-xl border border-border-gray space-y-1">
                    <label className="text-xs font-bold text-deep-navy flex items-center gap-1.5">
                      <Scale className="w-4 h-4 text-deep-navy" />
                      <span>Height (Meters) *</span>
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={vitalsForm.height}
                      onChange={(e) => setVitalsForm({ ...vitalsForm, height: Number(e.target.value) })}
                      className="w-full p-2.5 bg-white border border-border-gray rounded-xl text-sm font-bold text-deep-navy outline-none"
                    />
                  </div>

                  {/* Blood Pressure */}
                  <div className="p-3.5 bg-soft-gray rounded-xl border border-border-gray space-y-1">
                    <label className="text-xs font-bold text-deep-navy flex items-center gap-1.5">
                      <Heart className="w-4 h-4 text-rose-600" />
                      <span>Blood Pressure (mmHg)</span>
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        placeholder="Systolic (120)"
                        value={vitalsForm.bpSystolic}
                        onChange={(e) => setVitalsForm({ ...vitalsForm, bpSystolic: Number(e.target.value) })}
                        className="w-full p-2 bg-white border border-border-gray rounded-lg text-xs font-bold outline-none"
                      />
                      <input
                        type="number"
                        placeholder="Diastolic (80)"
                        value={vitalsForm.bpDiastolic}
                        onChange={(e) => setVitalsForm({ ...vitalsForm, bpDiastolic: Number(e.target.value) })}
                        className="w-full p-2 bg-white border border-border-gray rounded-lg text-xs font-bold outline-none"
                      />
                    </div>
                  </div>

                  {/* Pulse */}
                  <div className="p-3.5 bg-soft-gray rounded-xl border border-border-gray space-y-1">
                    <label className="text-xs font-bold text-deep-navy">Pulse Rate (bpm)</label>
                    <input
                      type="number"
                      required
                      value={vitalsForm.pulse}
                      onChange={(e) => setVitalsForm({ ...vitalsForm, pulse: Number(e.target.value) })}
                      className="w-full p-2 bg-white border border-border-gray rounded-lg text-sm font-bold outline-none"
                    />
                  </div>

                  {/* SpO2 */}
                  <div className="p-3.5 bg-soft-gray rounded-xl border border-border-gray space-y-1">
                    <label className="text-xs font-bold text-deep-navy">Oxygen SpO₂ (%)</label>
                    <input
                      type="number"
                      required
                      value={vitalsForm.spO2}
                      onChange={(e) => setVitalsForm({ ...vitalsForm, spO2: Number(e.target.value) })}
                      className="w-full p-2 bg-white border border-border-gray rounded-lg text-sm font-bold outline-none"
                    />
                  </div>

                  {/* Pain Score */}
                  <div className="p-3.5 bg-soft-gray rounded-xl border border-border-gray space-y-1 col-span-2">
                    <label className="text-xs font-bold text-deep-navy flex justify-between">
                      <span>Pain Severity Score (0 - 10)</span>
                      <span className="text-rose-600 font-extrabold">{vitalsForm.painScore} / 10</span>
                    </label>
                    <input
                      type="range"
                      min="0"
                      max="10"
                      value={vitalsForm.painScore}
                      onChange={(e) => setVitalsForm({ ...vitalsForm, painScore: Number(e.target.value) })}
                      className="w-full accent-deep-navy"
                    />
                  </div>

                  {/* Glucose */}
                  <div className="p-3.5 bg-soft-gray rounded-xl border border-border-gray space-y-1">
                    <label className="text-xs font-bold text-deep-navy">Random Blood Glucose (mg/dL)</label>
                    <input
                      type="number"
                      value={vitalsForm.glucose}
                      onChange={(e) => setVitalsForm({ ...vitalsForm, glucose: Number(e.target.value) })}
                      className="w-full p-2 bg-white border border-border-gray rounded-lg text-sm font-bold outline-none"
                    />
                  </div>
                </div>

                {/* Patient Blood Group / ABO Type - Filled by Nurse */}
                <div className="p-4 bg-rose-50/50 border border-rose-200 rounded-2xl space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-deep-navy uppercase tracking-wider flex items-center gap-1.5">
                      <Droplets className="w-4 h-4 text-rose-600" />
                      <span>Patient Blood Group / ABO Type (Assigned & Verified by Nurse) *</span>
                    </label>
                    <span className="text-xs font-extrabold text-rose-800 bg-rose-100 px-2.5 py-0.5 rounded-full border border-rose-300">
                      Selected: {vitalsForm.bloodGroup}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-9 gap-1.5">
                    {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Pending / Unknown'].map((bg) => (
                      <button
                        key={bg}
                        type="button"
                        onClick={() => setVitalsForm({ ...vitalsForm, bloodGroup: bg })}
                        className={`p-2 rounded-xl border text-xs font-bold transition-all text-center ${
                          vitalsForm.bloodGroup === bg
                            ? 'bg-rose-600 text-white border-rose-700 shadow-sm ring-1 ring-rose-600'
                            : 'bg-white text-deep-navy border-border-gray hover:bg-rose-50'
                        }`}
                      >
                        {bg}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Nurse Observations Notes */}
                <div>
                  <label className="block text-xs font-bold text-deep-navy mb-1">Nurse Clinical Observations & Triage Notes</label>
                  <textarea
                    rows={3}
                    value={vitalsForm.notes}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, notes: e.target.value })}
                    className="w-full p-3 bg-soft-gray border border-border-gray rounded-xl text-xs text-deep-navy outline-none font-medium"
                  />
                </div>

                {/* Action Submit */}
                <div className="p-4 bg-soft-gray rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-border-gray">
                  <div className="text-xs text-muted-navy">
                    Dispatch will change patient status to <strong className="text-deep-navy font-bold">WAITING_DOCTOR</strong>
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="bg-deep-navy text-soft-aqua hover:bg-deep-navy/90 font-bold text-xs px-6 py-3 rounded-xl shadow-md transition-all flex items-center justify-center gap-2"
                  >
                    <span>{submitting ? 'Dispatching...' : 'Save Vitals & Send to Doctor Queue'}</span>
                    <ArrowRight className="w-4 h-4 text-soft-aqua" />
                  </button>
                </div>
              </form>
            ) : (
              <div className="bg-white rounded-2xl p-12 text-center shadow-sm border border-border-gray space-y-3">
                <Activity className="w-12 h-12 text-soft-aqua mx-auto" />
                <h3 className="text-lg font-bold text-deep-navy">No Patient Selected for Triage</h3>
                <p className="text-xs text-muted-navy max-w-sm mx-auto">
                  Select a waiting patient from the queue on the left to record vital signs and ABO blood group.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* PRINTABLE TRIAGE VITAL SIGNS SLIP MODAL */}
      {showSlipModal && selectedVisit && (
        <div className="fixed inset-0 bg-deep-navy/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-border-gray space-y-4">
            <div className="text-center border-b border-border-gray pb-3 space-y-0.5">
              <h3 className="font-extrabold text-base text-deep-navy">MEDICARE HOSPITAL TRIAGE</h3>
              <p className="text-xs text-muted-navy">Official Vital Signs Slip</p>
              <p className="font-mono font-bold text-deep-navy text-xs bg-slate-100 inline-block px-3 py-0.5 rounded border">
                Queue Token: {selectedVisit.queueToken}
              </p>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between border-b py-1">
                <span className="text-muted-navy">Patient:</span>
                <strong className="text-deep-navy">{selectedVisit.patientName}</strong>
              </div>
              <div className="flex justify-between border-b py-1">
                <span className="text-muted-navy">Blood Group:</span>
                <strong className="text-rose-700 font-extrabold">{vitalsForm.bloodGroup}</strong>
              </div>
              <div className="flex justify-between border-b py-1">
                <span className="text-muted-navy">Blood Pressure:</span>
                <strong className="text-deep-navy">{vitalsForm.bpSystolic}/{vitalsForm.bpDiastolic} mmHg</strong>
              </div>
              <div className="flex justify-between border-b py-1">
                <span className="text-muted-navy">Temperature:</span>
                <strong className="text-deep-navy">{vitalsForm.temperature} °C</strong>
              </div>
              <div className="flex justify-between border-b py-1">
                <span className="text-muted-navy">Pulse Rate:</span>
                <strong className="text-deep-navy">{vitalsForm.pulse} bpm</strong>
              </div>
              <div className="flex justify-between border-b py-1">
                <span className="text-muted-navy">SpO₂ Oxygen:</span>
                <strong className="text-deep-navy">{vitalsForm.spO2} %</strong>
              </div>
              <div className="flex justify-between border-b py-1">
                <span className="text-muted-navy">BMI:</span>
                <strong className="text-deep-navy">{bmi} kg/m² ({bmiCategory.label})</strong>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-border-gray">
              <button
                type="button"
                onClick={() => setShowSlipModal(false)}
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
                <span>Print Slip</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default NurseTriagePage;

