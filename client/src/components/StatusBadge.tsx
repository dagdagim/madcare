import React from 'react';

interface StatusBadgeProps {
  status: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status }) => {
  let badgeStyle = 'bg-gray-100 text-gray-700 border-gray-300';
  let formatted = status?.replace(/_/g, ' ') || 'UNKNOWN';

  switch (status) {
    case 'REGISTERED':
    case 'WAITING_TRIAGE':
      badgeStyle = 'bg-amber-50 text-amber-700 border-amber-200';
      break;
    case 'TRIAGE_COMPLETED':
    case 'WAITING_DOCTOR':
      badgeStyle = 'bg-blue-50 text-blue-700 border-blue-200';
      break;
    case 'IN_CONSULTATION':
    case 'DOCTOR_REVIEW':
      badgeStyle = 'bg-teal-50 text-teal-700 border-teal-200 font-bold';
      break;
    case 'LAB_REQUESTED':
    case 'RADIOLOGY_REQUESTED':
    case 'LAB_IN_PROGRESS':
      badgeStyle = 'bg-purple-50 text-purple-700 border-purple-200';
      break;
    case 'PHARMACY':
      badgeStyle = 'bg-indigo-50 text-indigo-700 border-indigo-200';
      break;
    case 'DISCHARGED':
    case 'COMPLETED':
    case 'PAID':
      badgeStyle = 'bg-emerald-50 text-emerald-700 border-emerald-200';
      break;
    case 'UNPAID':
    case 'WAITING_PAYMENT':
      badgeStyle = 'bg-rose-50 text-rose-700 border-rose-200 font-bold';
      break;
    default:
      badgeStyle = 'bg-gray-50 text-gray-700 border-gray-200';
  }

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${badgeStyle}`}>
      {formatted}
    </span>
  );
};
