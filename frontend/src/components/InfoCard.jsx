import React from 'react';
import { UserCircle } from 'lucide-react';

const InfoRow = ({ label, value }) => (
  <div className="flex items-center justify-between px-4 py-3">
    <span className="text-sm text-gray-600">{label}</span>
    <span className="text-sm font-medium text-gray-900">{value || 'N/A'}</span>
  </div>
);

const InfoCard = ({ title, data }) => (
  <div className="flex w-full flex-col overflow-hidden rounded-lg bg-white shadow-md">
    <div className="flex items-center gap-3 bg-gradient-to-br from-[#1976d2] to-[#2196f3] px-4 py-3 text-white">
      <UserCircle className="h-8 w-8 shrink-0" aria-hidden />
      <h3 className="text-base font-bold">{title}</h3>
    </div>
    <div className="p-0">
      {Object.entries(data).map(([key, value], index) => (
        <React.Fragment key={key}>
          <InfoRow label={key} value={value} />
          {index < Object.keys(data).length - 1 ? (
            <hr className="border-gray-200" />
          ) : null}
        </React.Fragment>
      ))}
    </div>
  </div>
);

export default InfoCard;
