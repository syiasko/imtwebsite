import { useId } from "react";
import InfoTip from "./InfoTip";

export const inputClass =
  "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100 disabled:text-slate-600 focus:outline-none focus:ring-2 focus:ring-primary-600 focus:border-primary-600";

export function Label({ htmlFor, required, hint, children, className = "" }) {
  return (
    <div className={`mb-1 flex items-center gap-1.5 ${className}`}>
      <label htmlFor={htmlFor} className="text-sm font-medium text-slate-700">
        {children}
        {required && <span className="text-primary-600"> *</span>}
      </label>
      {hint && <InfoTip>{hint}</InfoTip>}
    </div>
  );
}

export function SectionTitle({ hint, children, as: Tag = "h2" }) {
  return (
    <div className="flex items-center gap-1.5">
      <Tag className={Tag === "h2" ? "text-lg font-bold text-slate-900" : "font-semibold text-slate-900"}>
        {children}
      </Tag>
      {hint && <InfoTip>{hint}</InfoTip>}
    </div>
  );
}

// Labelled input (or textarea with `rows`); other props go to the control.
export default function Field({ label, hint, required, className = "", value, onChange, rows, ...rest }) {
  const id = useId();
  const Control = rows ? "textarea" : "input";
  return (
    <div className={className}>
      <Label htmlFor={id} required={required} hint={hint}>
        {label}
      </Label>
      <Control
        id={id}
        rows={rows}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        className={inputClass}
        {...rest}
      />
    </div>
  );
}
