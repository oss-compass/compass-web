import React from 'react';

const ScoreRuleTable: React.FC<{
  headers: string[];
  children: React.ReactNode;
}> = ({ headers, children }) => {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="min-w-full border-collapse text-left text-[13px] leading-6 text-slate-700">
        <thead className="bg-slate-50">
          <tr>
            {headers.map((header) => (
              <th
                key={header}
                className="whitespace-nowrap border-b border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700"
              >
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">{children}</tbody>
      </table>
    </div>
  );
};

export default ScoreRuleTable;
