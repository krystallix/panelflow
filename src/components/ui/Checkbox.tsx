"use client";

import React from "react";
import { Checkbox as PineCheckbox } from "@risewise/pine-ui";
import { cn } from "@/lib/utils";

export interface CheckboxProps {
  id?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: React.ReactNode;
  description?: React.ReactNode;
  disabled?: boolean;
  className?: string;
}

/**
 * Accessible checkbox powered by @risewise/pine-ui with optional label and description.
 */
export const Checkbox: React.FC<CheckboxProps> = ({
  id,
  checked,
  onChange,
  label,
  description,
  disabled = false,
  className,
}) => {
  const generatedId = React.useId();
  const inputId = id || generatedId;

  return (
    <label
      htmlFor={inputId}
      className={cn(
        "flex items-start gap-3 py-1.5 px-2 -mx-2 rounded-lg transition-colors group select-none",
        disabled
          ? "opacity-40 cursor-not-allowed"
          : "hover:bg-muted cursor-pointer",
        className
      )}
    >
      <div className="relative flex items-center justify-center mt-[2px] shrink-0">
        <PineCheckbox
          id={inputId}
          checked={checked}
          disabled={disabled}
          onCheckedChange={(next) => !disabled && onChange(Boolean(next))}
        />
      </div>
      {(label || description) && (
        <div className="flex-1 min-w-0">
          {label && (
            <div
              className={cn(
                "leading-[1.45]",
                description
                  ? "text-xs font-medium text-foreground"
                  : "text-[12.5px] font-normal text-foreground/85"
              )}
            >
              {label}
            </div>
          )}
          {description && (
            <div className="text-[11px] text-muted-foreground mt-0.5 leading-normal">
              {description}
            </div>
          )}
        </div>
      )}
    </label>
  );
};
