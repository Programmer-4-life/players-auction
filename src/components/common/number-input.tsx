"use client";

import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";

/** Numeric input that keeps a local string (so users can clear/retype) and emits number | null. */
export function NumberInput({
  value,
  onValueChange,
  allowEmpty = false,
  min = 0,
  max,
  placeholder,
  className,
  id,
  "aria-label": ariaLabel,
}: {
  value: number | null;
  onValueChange: (v: number | null) => void;
  allowEmpty?: boolean;
  min?: number;
  max?: number;
  placeholder?: string;
  className?: string;
  id?: string;
  "aria-label"?: string;
}) {
  const [text, setText] = useState(value === null ? "" : String(value));
  useEffect(() => {
    const parsed = text === "" ? null : Number(text);
    if (parsed !== value) setText(value === null ? "" : String(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <Input
      id={id}
      aria-label={ariaLabel}
      type="number"
      inputMode="numeric"
      min={min}
      max={max}
      placeholder={placeholder}
      className={className}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        if (e.target.value === "") onValueChange(allowEmpty ? null : 0);
        else {
          const n = Math.round(Number(e.target.value));
          if (Number.isFinite(n)) onValueChange(n);
        }
      }}
    />
  );
}
