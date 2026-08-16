import React, { useState, useEffect } from 'react';
import {
  Building2,
  UserPlus,
  RotateCw,
  MessageSquare
} from 'lucide-react';
import { getAdmissionsApi, createAdmissionApi, addNursingNoteApi, dischargeAdmissionApi, searchPatientsApi } from '../services/api';
import { IAdmission, IPatient } from '../types';

export const InpatientPage: React.FC = () => {
  const [admissions, setAdmissions] = useState<IAdmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedAdmission, setSelectedAdmission] = useState<IAdmission | null>(null);
  const [showAdmitModal, setShowAdmitModal] = useState(false);
  const [newNote, setNewNote] = useState('');

  // Form State
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<IPatient[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<IPatient | null>(null);
  const [wardName, setWardName] = useState('General Male Ward');
  const [roomNo, setRoomNo] = useState('Room 101');
  const [bedNo, setBedNo] = useState('Bed 01');
  const [dailyRate, setDailyRate] = useState(600);

  const wards = [
    { name: 'General Male Ward', totalBeds: 12, rate: 600 },
    { name: 'General Female Ward', totalBeds: 12, rate: 600 },
    { name: 'Pediatric Ward', totalBeds: 8, rate: 550 },
    { name: 'Surgical ICU', totalBeds: 6, rate: 1500 },
    { name: 'Maternity Ward', totalBeds: 10, rate: 700 }
  ];

  const fetchAdmissions = async () => {
    try {
      setLoading(true);
      const res = await getAdmissionsApi();
      setAdmissions(res.data);
      if (res.data.length > 0 && !selectedAdmission) {
        setSelectedAdmission(res.data[0]);
      }
    } catch (err) {
      console.error('Failed to load admissions:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAdmissions();
  }, []);

  const handlePatientSearch = async (val: string) => {
    setSearchQuery(val);
    if (!val.trim()) {
      setSearchResults([]);
      return;
    }
    try {
      const res = await searchPatientsApi(val);
      setSearchResults(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  const handleAdmitSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatient) {
      alert('Please select a patient to admit');
      return;
    }
    try {
      const res = await createAdmissionApi({
        patientId: selectedPatient.patientId,
        patientName: selectedPatient.fullName,
        visitId: `VIS-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`,
        wardName,
        roomNo,
        bedNo,
        dailyRate
      });
      setShowAdmitModal(false);
      setSelectedPatient(null);
      setSearchQuery('');
      await fetchAdmissions();
      setSelectedAdmission(res.data);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to admit patient');
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAdmission || !newNote.trim()) return;
    try {
      const res = await addNursingNoteApi(selectedAdmission._id || selectedAdmission.admissionId, newNote);
      setSelectedAdmission(res.data);
      setNewNote('');
      fetchAdmissions();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to add note');
    }
  };

  const handleDischarge = async (id: string) => {
    if (!window.confirm('Are you sure you want to discharge this inpatient? Bed will be released.')) return;
    try {
      const res = await dischargeAdmissionApi(id);
      setSelectedAdmission(res.data);
      fetchAdmissions();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to discharge patient');
    }
  };

  const activeAdmissions = admissions.filter(a => a.status === 'ADMITTED');

  return (
    <div className="p-6 space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl shadow-sm border border-border-gray">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-deep-navy">Inpatient & Ward Management</h1>
            <span className="px-3 py-1 bg-soft-aqua/20 text-deep-navy font-semibold text-xs rounded-full border border-soft-aqua">
              {activeAdmissions.length} Occupied Beds
            </span>
          </div>
          <p className="text-muted-navy text-sm mt-1">
            Manage bed allocations, nursing ward rounds, daily vitals, and inpatient discharge workflows.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={fetchAdmissions}
            className="p-2.5 rounded-xl border border-border-gray hover:bg-soft-gray text-deep-navy transition-all"
            title="Refresh Wards"
          >
            <RotateCw className="w-5 h-5" />
          </button>
          <button
            onClick={() => setShowAdmitModal(true)}
            className="flex items-center gap-2 px-5 py-2.5 bg-deep-navy hover:bg-deep-navy/90 text-white font-medium rounded-xl shadow-md transition-all"
          >
            <UserPlus className="w-5 h-5 text-soft-aqua" />
            <span>Admit Patient to Ward</span>
          </button>
        </div>
      </div>

      {/* Ward Occupancy Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {wards.map((w, idx) => {
          const occupiedCount = admissions.filter(a => a.wardName === w.name && a.status === 'ADMITTED').length;
          const availableCount = w.totalBeds - occupiedCount;
          return (
            <div key={idx} className="bg-white p-4 rounded-xl border border-border-gray shadow-sm hover:shadow-md transition-all">
              <div className="flex items-center justify-between">
                <Building2 className="w-6 h-6 text-deep-navy" />
                <span className="text-xs font-semibold text-muted-navy">{w.rate} ETB/day</span>
              </div>
              <h3 className="font-semibold text-deep-navy mt-2 text-sm">{w.name}</h3>
              <div className="flex items-center justify-between mt-3 text-xs">
                <span className="text-emerald-700 font-medium">{availableCount} Free</span>
                <span className="text-amber-700 font-medium">{occupiedCount} Occupied</span>
              </div>
              <div className="w-full bg-soft-gray h-2 rounded-full mt-2 overflow-hidden">
                <div
                  className="bg-deep-navy h-full transition-all"
                  style={{ width: `${(occupiedCount / w.totalBeds) * 100}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Main Grid: Admission List + Detail Nursing Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Active Patients Table */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-border-gray shadow-sm p-6 space-y-4">
          <h2 className="text-lg font-bold text-deep-navy">Admitted Inpatients</h2>

          {loading ? (
            <div className="p-8 text-center text-muted-navy">Loading inpatient wards...</div>
          ) : admissions.length === 0 ? (
            <div className="p-8 text-center text-muted-navy">No active inpatient admissions.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-soft-gray text-muted-navy font-semibold text-xs border-b border-border-gray">
                    <th className="p-3">Admission ID</th>
                    <th className="p-3">Patient Name</th>
                    <th className="p-3">Ward & Bed</th>
                    <th className="p-3">Daily Rate</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-gray">
                  {admissions.map(adm => {
                    const isSelected = selectedAdmission?._id === adm._id;
                    return (
                      <tr
                        key={adm._id}
                        onClick={() => setSelectedAdmission(adm)}
                        className={`cursor-pointer hover:bg-aqua-mist/50 transition-colors ${
                          isSelected ? 'bg-soft-aqua/10 font-medium' : ''
                        }`}
                      >
                        <td className="p-3 text-deep-navy font-semibold">{adm.admissionId}</td>
                        <td className="p-3 text-deep-navy">{adm.patientName}</td>
                        <td className="p-3 text-muted-navy">
                          <div>{adm.wardName}</div>
                          <div className="text-xs text-deep-navy/70">{adm.roomNo} • {adm.bedNo}</div>
                        </td>
                        <td className="p-3 text-deep-navy font-medium">{adm.dailyRate} ETB</td>
                        <td className="p-3">
                          <span
                            className={`px-2.5 py-1 text-xs rounded-full font-semibold ${
                              adm.status === 'ADMITTED'
                                ? 'bg-amber-100 text-amber-800 border border-amber-200'
                                : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                            }`}
                          >
                            {adm.status}
                          </span>
                        </td>
                        <td className="p-3">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedAdmission(adm);
                            }}
                            className="px-3 py-1 text-xs bg-soft-gray hover:bg-border-gray text-deep-navy rounded-lg transition-all"
                          >
                            Select
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Selected Inpatient Detail & Nursing Chart */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-border-gray shadow-sm p-6 space-y-5">
          {selectedAdmission ? (
            <>
              <div className="flex items-center justify-between pb-4 border-b border-border-gray">
                <div>
                  <h3 className="text-xl font-bold text-deep-navy">{selectedAdmission.patientName}</h3>
                  <p className="text-xs text-muted-navy">
                    {selectedAdmission.admissionId} • Admitted by {selectedAdmission.admittedByDoctor}
                  </p>
                </div>
                {selectedAdmission.status === 'ADMITTED' && (
                  <button
                    onClick={() => handleDischarge(selectedAdmission._id || selectedAdmission.admissionId)}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs rounded-xl shadow-sm transition-all"
                  >
                    Discharge Inpatient
                  </button>
                )}
              </div>

              {/* Ward Location Pill Box */}
              <div className="grid grid-cols-2 gap-3 bg-aqua-mist p-4 rounded-xl border border-soft-aqua/40 text-xs">
                <div>
                  <span className="text-muted-navy block">Ward Name</span>
                  <span className="font-bold text-deep-navy">{selectedAdmission.wardName}</span>
                </div>
                <div>
                  <span className="text-muted-navy block">Room & Bed</span>
                  <span className="font-bold text-deep-navy">{selectedAdmission.roomNo} ({selectedAdmission.bedNo})</span>
                </div>
                <div>
                  <span className="text-muted-navy block">Daily Rate</span>
                  <span className="font-bold text-deep-navy">{selectedAdmission.dailyRate} ETB / day</span>
                </div>
                <div>
                  <span className="text-muted-navy block">Admission Date</span>
                  <span className="font-bold text-deep-navy">
                    {new Date(selectedAdmission.admissionDate).toLocaleDateString()}
                  </span>
                </div>
              </div>

              {/* Nursing Ward Notes Timeline */}
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <MessageSquare className="w-5 h-5 text-deep-navy" />
                  <h4 className="font-bold text-deep-navy text-sm">Nursing Ward Notes Log</h4>
                </div>

                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {(selectedAdmission.nursingNotes || []).map((note, nIdx) => (
                    <div key={nIdx} className="p-3 bg-soft-gray rounded-xl text-xs text-deep-navy border border-border-gray">
                      {note}
                    </div>
                  ))}
                </div>

                {/* Add Note Input */}
                {selectedAdmission.status === 'ADMITTED' && (
                  <form onSubmit={handleAddNote} className="flex gap-2 pt-2">
                    <input
                      type="text"
                      value={newNote}
                      onChange={e => setNewNote(e.target.value)}
                      placeholder="Add nursing ward round observation..."
                      className="flex-1 px-3 py-2 text-xs border border-border-gray rounded-xl focus:ring-2 focus:ring-soft-aqua outline-none"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 bg-deep-navy text-white text-xs font-semibold rounded-xl hover:bg-deep-navy/90 transition-all"
                    >
                      Post Note
                    </button>
                  </form>
                )}
              </div>
            </>
          ) : (
            <div className="p-12 text-center text-muted-navy">Select an inpatient to view ward chart.</div>
          )}
        </div>
      </div>

      {/* Admit Patient Modal */}
      {showAdmitModal && (
        <div className="fixed inset-0 bg-deep-navy/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-border-gray space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border-gray">
              <h3 className="text-lg font-bold text-deep-navy">Admit Patient to Ward</h3>
              <button onClick={() => setShowAdmitModal(false)} className="text-muted-navy hover:text-deep-navy font-bold">
                ✕
              </button>
            </div>

            <form onSubmit={handleAdmitSubmit} className="space-y-4">
              {/* Patient Search */}
              <div>
                <label className="block text-xs font-semibold text-deep-navy mb-1">Search Patient</label>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => handlePatientSearch(e.target.value)}
                  placeholder="Type name or Patient ID (e.g. Helen Vance)..."
                  className="w-full px-3 py-2 text-xs border border-border-gray rounded-xl focus:ring-2 focus:ring-soft-aqua outline-none"
                />

                {searchResults.length > 0 && (
                  <div className="mt-2 border border-border-gray rounded-xl overflow-hidden divide-y divide-border-gray max-h-32 overflow-y-auto">
                    {searchResults.map(p => (
                      <div
                        key={p._id}
                        onClick={() => {
                          setSelectedPatient(p);
                          setSearchResults([]);
                          setSearchQuery(p.fullName);
                        }}
                        className="p-2.5 text-xs hover:bg-soft-gray cursor-pointer flex justify-between"
                      >
                        <span className="font-semibold text-deep-navy">{p.fullName}</span>
                        <span className="text-muted-navy">{p.patientId}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {selectedPatient && (
                <div className="p-3 bg-soft-aqua/20 border border-soft-aqua rounded-xl text-xs flex justify-between">
                  <div>
                    <span className="font-bold text-deep-navy">{selectedPatient.fullName}</span> ({selectedPatient.gender}, {selectedPatient.age} yrs)
                  </div>
                  <span className="text-muted-navy font-mono">{selectedPatient.patientId}</span>
                </div>
              )}

              {/* Ward Selection */}
              <div>
                <label className="block text-xs font-semibold text-deep-navy mb-1">Target Ward</label>
                <select
                  value={wardName}
                  onChange={e => {
                    setWardName(e.target.value);
                    const found = wards.find(w => w.name === e.target.value);
                    if (found) setDailyRate(found.rate);
                  }}
                  className="w-full px-3 py-2 text-xs border border-border-gray rounded-xl focus:ring-2 focus:ring-soft-aqua outline-none"
                >
                  {wards.map((w, idx) => (
                    <option key={idx} value={w.name}>
                      {w.name} ({w.rate} ETB/day)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-deep-navy mb-1">Room No</label>
                  <input
                    type="text"
                    value={roomNo}
                    onChange={e => setRoomNo(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-border-gray rounded-xl outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-deep-navy mb-1">Bed No</label>
                  <input
                    type="text"
                    value={bedNo}
                    onChange={e => setBedNo(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-border-gray rounded-xl outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-deep-navy mb-1">Daily Rate (ETB)</label>
                  <input
                    type="number"
                    value={dailyRate}
                    onChange={e => setDailyRate(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs border border-border-gray rounded-xl outline-none font-medium"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-border-gray">
                <button
                  type="button"
                  onClick={() => setShowAdmitModal(false)}
                  className="px-4 py-2 border border-border-gray text-xs font-semibold rounded-xl text-deep-navy hover:bg-soft-gray transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-deep-navy text-white text-xs font-semibold rounded-xl hover:bg-deep-navy/90 transition-all shadow-md"
                >
                  Confirm Ward Admission
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
