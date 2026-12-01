"use client";

import React from "react";
import {
  Input as PineInput,
  type InputProps as PineInputProps,
} from "@risewise/pine-ui";
import { cn } from "@/lib/utils";

export interface InputProps extends Omit<PineInputProps, "className"> {
  leftIcon?: React.ReactNode;
  rightElement?: React.ReactNode;
  containerClassName?: string;
  className?: string;
}

/**
 * Text input primitive powered by @risewise/pine-ui with optional leading icon or trailing element.
 */
export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, containerClassName, leftIcon, rightElement, size = "md", ...props }, ref) => {
    if (!leftIcon && !rightElement) {
      return (
        <PineInput
          ref={ref}
          size={size}
          className={className}
          {...props}
        />
      );
    }

    return (
      <div className={cn("relative flex items-center w-full", containerClassName)}>
        {leftIcon && (
          <span className="absolute left-3 flex items-center pointer-events-none text-muted-foreground">
            {leftIcon}
          </span>
        )}
        <PineInput
          ref={ref}
          size={size}
          className={cn(
            leftIcon ? "pl-9" : undefined,
            rightElement ? "pr-9" : undefined,
            className
          )}
          {...props}
        />
        {rightElement && (
          <span className="absolute right-2.5 flex items-center">{rightElement}</span>
        )}
      </div>
    );
  }
);
Input.displayName = "Input";
