import React from 'react';

const TONES = {
  waiting: 'bg-amber-50 text-amber-900 border-amber-200',
  active: 'bg-brand-50 text-brand-800 border-brand-200',
  attention: 'bg-sky-50 text-sky-900 border-sky-200',
  done: 'bg-green-50 text-green-800 border-green-200',
  stop: 'bg-rose-50 text-rose-800 border-rose-200',
  neutral: 'bg-slate-50 text-slate-700 border-slate-200'
};

const STATUS: Record<string, [string, keyof typeof TONES]> = {
  WAITING_REGISTRATION_PAYMENT: ['Registration unpaid', 'stop'],
  REGISTERED: ['Registered', 'waiting'],
  'Awaiting payment': ['Not paid yet', 'stop'],
  WAITING_TRIAGE: ['Waiting for triage', 'waiting'],
  TRIAGE_COMPLETED: ['Waiting for doctor', 'waiting'],
  WAITING_DOCTOR: ['Waiting for doctor', 'waiting'],
  IN_CONSULTATION: ['With doctor', 'active'],
  LAB_REQUESTED: ['At the lab', 'active'],
  RADIOLOGY_REQUESTED: ['At radiology', 'active'],
  LAB_COMPLETED: ['Results ready', 'attention'],
  RADIOLOGY_COMPLETED: ['Results ready', 'attention'],
  DOCTOR_REVIEW: ['Results ready', 'attention'],
  PHARMACY: ['At the pharmacy', 'active'],
  ADMITTED: ['In a ward', 'active'],
  DISCHARGED: ['Finished', 'done'],
  ORDERED: ['Ordered', 'waiting'],
  IN_PROGRESS: ['In progress', 'active'],
  COMPLETED: ['Completed', 'done'],
  PENDING: ['Pending', 'waiting'],
  DISPENSED: ['Dispensed', 'done'],
  CANCELLED: ['Cancelled', 'neutral'],
  NO_SHOW: ['Did not come', 'neutral'],
  'No-show': ['Did not come', 'neutral'],
  'Checked-In': ['Checked in', 'done'],
  UNPAID: ['Unpaid', 'stop'],
  PARTIAL: ['Part paid', 'waiting'],
  PAID: ['Paid', 'done'],
  EXEMPT: ['No charge', 'neutral'],
  READY: ['Ready', 'active']
};

export const statusLabel = (status: string): string => {
  if (STATUS[status]) return STATUS[status][0];
  const words = (status || 'Unknown').replace(/_/g, ' ').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

export const StatusBadge: React.FC<{ status: string }> = ({ status }) => (
  <span className={`inline-flex self-center shrink-0 items-center whitespace-nowrap px-2 py-0.5 rounded-md text-2xs font-semibold border ${TONES[STATUS[status]?.[1] || 'neutral']}`}>
    {statusLabel(status)}
  </span>
);
