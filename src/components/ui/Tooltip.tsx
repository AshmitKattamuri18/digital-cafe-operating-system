import * as React from "react";

export function Tooltip({ label, children }: { label: string; children: React.ReactElement }) {
  const id = React.useId();
  const [visible, setVisible] = React.useState(false);
  return (
    <span
      className="relative inline-flex"
      onMouseEnter={() => {
        setVisible(true);
      }}
      onMouseLeave={() => {
        setVisible(false);
      }}
      onFocus={() => {
        setVisible(true);
      }}
      onBlur={() => {
        setVisible(false);
      }}
    >
      {React.cloneElement(children, { "aria-describedby": visible ? id : undefined } as Record<
        string,
        string | undefined
      >)}
      {visible && (
        <span
          role="tooltip"
          id={id}
          className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-1.5 -translate-x-1/2 rounded-lg bg-espresso-900 px-2.5 py-1 text-[0.75rem] font-medium whitespace-nowrap text-amber-50 shadow-lg"
        >
          {label}
        </span>
      )}
    </span>
  );
}
