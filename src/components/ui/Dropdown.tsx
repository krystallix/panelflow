"use client";

import React, { useEffect, useRef } from "react";
import { Check, ChevronRight } from "lucide-react";
import { Separator } from "@risewise/pine-ui";
import { cn } from "@/lib/utils";

export interface DropdownProps {
  isOpen: boolean;
  onClose: () => void;
  trigger: React.ReactNode;
  children: React.ReactNode;
  align?: "left" | "right";
  widthClassName?: string;
  className?: string;
}

/**
 * Dropdown menu container styled with @risewise/pine-ui surface & elevation tokens.
 */
export const Dropdown: React.FC<DropdownProps> = ({
  isOpen,
  onClose,
  trigger,
  children,
  align = "left",
  widthClassName = "w-56",
  className,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: PointerEvent | MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("pointerdown", handleClickOutside, true);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handleClickOutside, true);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  return (
    <div ref={containerRef} className={cn("relative", className)}>
      {trigger}
      {isOpen && (
        <div
          className={cn(
            "absolute top-full mt-1.5 rounded-xl border border-border bg-surface p-1 text-surface-foreground shadow-overlay z-50 animate-in fade-in zoom-in-95 duration-100",
            align === "right" ? "right-0" : "left-0",
            widthClassName
          )}
        >
          {children}
        </div>
      )}
    </div>
  );
};

export interface DropdownItemProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon?: React.ReactNode;
  checked?: boolean;
  shortcut?: string;
}

export const DropdownItem: React.FC<DropdownItemProps> = ({
  icon,
  checked,
  shortcut,
  disabled,
  className,
  children,
  ...props
}) => (
  <button
    type="button"
    disabled={disabled}
    className={cn(
      "w-full text-left px-3 py-2 rounded-lg flex items-center justify-between text-xs transition-colors",
      disabled
        ? "opacity-40 cursor-not-allowed text-muted-foreground"
        : "text-foreground hover:bg-secondary cursor-pointer",
      className
    )}
    {...props}
  >
    <div className="flex items-center gap-2 min-w-0">
      {icon && <span className="shrink-0 text-muted-foreground">{icon}</span>}
      <span className="truncate">{children}</span>
    </div>
    <div className="flex items-center gap-1.5 shrink-0">
      {shortcut && <span className="text-[10px] text-subtle-foreground font-mono">{shortcut}</span>}
      {checked && <Check className="w-3.5 h-3.5 text-muted-foreground" />}
    </div>
  </button>
);

export const DropdownSeparator: React.FC<{ className?: string }> = ({ className }) => (
  <Separator className={cn("my-1", className)} />
);

export interface DropdownSubmenuProps {
  label: React.ReactNode;
  icon?: React.ReactNode;
  checked?: boolean;
  onTriggerClick?: () => void;
  children: React.ReactNode;
  widthClassName?: string;
}

/**
 * Hover-triggered flyout submenu nested inside a Dropdown.
 */
export const DropdownSubmenu: React.FC<DropdownSubmenuProps> = ({
  label,
  icon,
  checked,
  onTriggerClick,
  children,
  widthClassName = "w-52",
}) => (
  <div className="relative group/submenu">
    <button
      type="button"
      onClick={onTriggerClick}
      className="w-full text-left px-3 py-2 rounded-lg flex items-center justify-between text-xs transition-colors text-foreground hover:bg-secondary cursor-pointer"
    >
      <div className="flex items-center gap-2 min-w-0">
        {icon && <span className="shrink-0 text-muted-foreground">{icon}</span>}
        <span className="truncate">{label}</span>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        {checked && <Check className="w-3.5 h-3.5 text-muted-foreground" />}
        <ChevronRight className="w-3.5 h-3.5 opacity-60" />
      </div>
    </button>
    <div className={cn("hidden group-hover/submenu:block absolute left-full top-0 pl-1 z-50", widthClassName)}>
      <div className="rounded-xl border border-border bg-surface p-1 text-surface-foreground shadow-overlay">
        {children}
      </div>
    </div>
  </div>
);
