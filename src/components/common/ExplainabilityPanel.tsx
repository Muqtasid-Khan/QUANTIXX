import React, { useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp } from 'lucide-react';

export interface ExplainabilitySpec {
  artifactCode: string;
  title: string;
  formula: string;
  variables: string;
  assumptions: string;
  methodology: string;
  selectionRationale: string;
  financialMeaning: string;
  limitations: string;
}

export const ExplainabilityPanel: React.FC<{
  spec: ExplainabilitySpec;
  defaultOpen?: boolean;
}> = ({ spec, defaultOpen = false }) => {
  const [open, setOpen] = useState(defaultOpen);

  const items = [
    { label: 'Formula Used', value: spec.formula, mono: true },
    { label: 'Variables Involved', value: spec.variables },
    { label: 'Model Assumptions', value: spec.assumptions },
    { label: 'How It Was Computed', value: spec.methodology },
    { label: 'Why This Solution / Model Was Selected', value: spec.selectionRationale },
    { label: 'Financial Interpretation', value: spec.financialMeaning },
    { label: 'Known Limitations', value: spec.limitations },
  ];

  return (
    <div className="rounded-xl border border-[#C5A66A]/35 bg-[#101C2C]/95 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[#16263A] transition-colors"
      >
        <div className="flex items-center gap-2.5">
          <BookOpen className="h-4 w-4 text-[#C5A66A] shrink-0" />
          <div>
            <div className="text-xs font-semibold text-[#F3F0E9]">
              Explainable Intelligence — {spec.title}
            </div>
            <div className="text-[11px] text-[#D8DEE5]/70">
              {spec.artifactCode} · Inspect formula, assumptions, justification, and limitations
            </div>
          </div>
        </div>
        {open ? (
          <ChevronUp className="h-4 w-4 text-[#C5A66A] shrink-0" />
        ) : (
          <ChevronDown className="h-4 w-4 text-[#D8DEE5]/70 shrink-0" />
        )}
      </button>

      {open && (
        <div className="border-t border-[#263C52] p-4 grid grid-cols-1 md:grid-cols-2 gap-3.5 bg-[#0C1624]">
          {items.map((item) => (
            <div
              key={item.label}
              className="min-w-0 rounded-lg border border-[#263C52]/80 bg-[#101C2C] p-3 space-y-1"
            >
              <div className="text-[11px] font-semibold text-[#C5A66A]">{item.label}</div>
              <div
                className={`text-xs text-[#D8DEE5] leading-relaxed break-words ${
                  item.mono ? 'font-mono text-[11px] text-[#F3F0E9] overflow-x-auto' : ''
                }`}
              >
                {item.value}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
