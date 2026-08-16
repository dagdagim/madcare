import React, { useState, useEffect } from 'react';
import { getPatientByIdApi, getLabOrdersApi, getPrescriptionsApi } from '../services/api';
import { Patient, Visit, LaboratoryOrder, Prescription } from '../types';
import { User, TestTube, Pill } from 'lucide-react';

export const PatientPortalPage: React.FC = () => {
  const [patientData, setPatientData] = useState<{ patient: Patient; visits: Visit[] } | null>(null);
  const [labOrders, setLabOrders] = useState<LaboratoryOrder[]>([]);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchPatientPortal = async () => {
      try {
        setLoading(true);
        const pRes = await getPatientByIdApi('MC-2026-000245');
        setPatientData(pRes.data);

        const lRes = await getLabOrdersApi();
        setLabOrders(lRes.data.filter((o: any) => o.patientId === 'MC-2026-000245'));

        const rxRes = await getPrescriptionsApi();
        setPrescriptions(rxRes.data.filter((r: any) => r.patientId === 'MC-2026-000245'));
      } catch (err) {
        console.error('Fetch patient portal error:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchPatientPortal();
  }, []);

  return (
    <div className="p-6 space-y-6">
      {/* Banner */}
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-border-gray flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-deep-navy flex items-center gap-2">
            <User className="w-6 h-6 text-soft-aqua" />
            <span>Personal Patient Health Portal</span>
          </h1>
          <p className="text-xs text-muted-navy mt-1">
            Secure patient access to view official medical records, laboratory results, active prescriptions, and appointments.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="bg-white p-12 text-center text-muted-navy rounded-2xl border border-border-gray shadow-sm">
          Loading personal health records...
        </div>
      ) : patientData && (
        <div className="space-y-6">
          {/* Personal Details Card */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-border-gray flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <span className="font-mono text-xs font-bold text-deep-navy bg-soft-aqua/20 px-2.5 py-1 rounded">
                {patientData.patient.patientId}
              </span>
              <h2 className="text-2xl font-bold text-deep-navy mt-2">{patientData.patient.fullName}</h2>
              <p className="text-xs text-muted-navy mt-1">
                {patientData.patient.age} Yrs • {patientData.patient.gender} • Blood Group: <strong className="text-red-600">{patientData.patient.bloodGroup}</strong>
              </p>
            </div>

            <div className="text-right text-xs space-y-1">
              <p className="text-muted-navy">Emergency Contact:</p>
              <p className="font-bold text-deep-navy">{patientData.patient.emergencyContactName}</p>
              <p className="text-muted-navy">{patientData.patient.emergencyContactPhone}</p>
            </div>
          </div>

          {/* Content Tabs Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Lab Results */}
            <div className="bg-white p-5 rounded-2xl shadow-sm border border-border-gray space-y-3">
              <h3 className="text-xs font-bold text-deep-navy uppercase flex items-center gap-2 border-b pb-3">
                <TestTube className="w-4 h-4 text-purple-600" />
                <span>My Laboratory Reports</span>
              </h3>
              {labOrders.length === 0 ? (
                <p className="text-xs text-muted-navy p-3">No laboratory test orders on record.</p>
              ) : (
                labOrders.map(lab => (
                  <div key={lab._id} className="p-3 bg-soft-gray rounded-xl space-y-1 text-xs">
                    <div className="flex justify-between font-bold text-deep-navy">
                      <span>Order: {lab.orderId}</span>
                      <span className="text-emerald-700">{lab.orderStatus}</span>
                    </div>
                    {lab.tests.map((t, idx) => (
                      <p key={idx} className="text-muted-navy">
                        • {t.testName}: <strong className="text-deep-navy">{t.resultValue || 'Pending'}</strong>
                      </p>
                    ))}
                  </div>
                ))
              )}
            </div>

            {/* Prescriptions */}
            <div className="bg-white p-5 rounded-2xl shadow-sm border border-border-gray space-y-3">
              <h3 className="text-xs font-bold text-deep-navy uppercase flex items-center gap-2 border-b pb-3">
                <Pill className="w-4 h-4 text-teal-600" />
                <span>My Prescriptions</span>
              </h3>
              {prescriptions.length === 0 ? (
                <p className="text-xs text-muted-navy p-3">No active prescriptions on record.</p>
              ) : (
                prescriptions.map(rx => (
                  <div key={rx._id} className="p-3 bg-soft-gray rounded-xl space-y-1 text-xs">
                    <div className="flex justify-between font-bold text-deep-navy">
                      <span>Rx: {rx.prescriptionId}</span>
                      <span className="text-indigo-700">{rx.status}</span>
                    </div>
                    {rx.items.map((item, idx) => (
                      <p key={idx} className="text-muted-navy">
                        • {item.medicineName} — {item.dose} ({item.frequency})
                      </p>
                    ))}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PatientPortalPage;
