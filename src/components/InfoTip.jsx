import { useId, useLayoutEffect, useRef, useState } from "react";

const GUTTER = 8;

// Secondary help text behind an (i) button: hover, keyboard focus and tap all
// open it, Escape closes it. Screen readers get the text via aria-describedby.
export default function InfoTip({ children, label = "Info" }) {
  const [open, setOpen] = useState(false);
  const [shift, setShift] = useState(0);
  const tipRef = useRef(null);
  const id = useId();

  // Keep the bubble inside the viewport (narrow phones, right-hand columns).
  useLayoutEffect(() => {
    if (!open) return setShift(0);
    const { left, right } = tipRef.current.getBoundingClientRect();
    const overflow = right - (document.documentElement.clientWidth - GUTTER);
    setShift(overflow > 0 ? -Math.min(overflow, left - GUTTER) : 0);
  }, [open]);

  return (
    <span
      className="relative inline-flex align-middle"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label={label}
        aria-describedby={id}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
        className="-m-1 p-1 rounded-full text-slate-400 hover:text-primary-700 focus-visible:text-primary-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
      >
        <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="h-4 w-4">
          <path
            fillRule="evenodd"
            d="M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-7-4a1 1 0 1 1-2 0 1 1 0 0 1 2 0ZM9 9a.75.75 0 0 0 0 1.5h.253a.25.25 0 0 1 .244.304l-.459 2.066A1.75 1.75 0 0 0 10.747 15H11a.75.75 0 0 0 0-1.5h-.253a.25.25 0 0 1-.244-.304l.459-2.066A1.75 1.75 0 0 0 9.253 9H9Z"
            clipRule="evenodd"
          />
        </svg>
      </button>
      <span
        ref={tipRef}
        role="tooltip"
        id={id}
        style={{ transform: `translateX(${shift}px)` }}
        className={`${open ? "block" : "hidden"} absolute left-0 top-full z-30 mt-2 w-64 max-w-[calc(100vw-1rem)] rounded-lg bg-slate-900 px-3 py-2 text-left text-xs font-normal normal-case tracking-normal leading-relaxed text-white shadow-lg`}
      >
        {children}
      </span>
    </span>
  );
}
