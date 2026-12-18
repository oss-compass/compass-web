import React from 'react';

const UnevaluatedStepContent = () => (
  <>
    <div className="mt-3 flex flex-col items-center gap-1">
      <div className="flex items-center gap-1.5">
        <span className="h-px w-5 bg-slate-300" />
        <span className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">
          Not Evaluated
        </span>
        <span className="h-px w-5 bg-slate-300" />
      </div>
    </div>

    <div className="mt-3 flex flex-1 flex-col rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-2 py-1.5">
      <div className="flex flex-1 flex-col items-center justify-center gap-2 py-2">
        <svg
          className="h-7 w-7 text-slate-300"
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <circle
            cx="12"
            cy="12"
            r="9"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeDasharray="3 2"
          />
          <path
            d="M9 12h6M12 9v6"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
        <span className="text-center text-base leading-4 text-slate-400">
          本次未评估
        </span>
      </div>
    </div>
  </>
);

export default UnevaluatedStepContent;
