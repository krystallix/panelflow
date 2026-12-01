"use client";

import React from "react";
import { Switch as PineSwitch } from "@risewise/pine-ui";
import { cn } from "@/lib/utils";

export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  label?: string;
  className?: string;
}

/**
 * Compact toggle switch primitive powered by @risewise/pine-ui.
 */
export const Switch: React.FC<SwitchProps> = ({
  checked,
  onChange,
  disabled = false,
  label,
  className,
}) => {
  return (
    <PineSwitch
      checked={checked}
      disabled={disabled}
      aria-label={label}
      onCheckedChange={(next) => !disabled && onChange(Boolean(next))}
      className={cn(className)}
    />
  );
};
