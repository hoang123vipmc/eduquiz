import React from "react"
import { LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"

interface EmptyStateProps {
  icon: LucideIcon
  title: string
  description: string
  action?: {
    label: string
    onClick: () => void
    icon?: LucideIcon
  }
  className?: string
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className
}: EmptyStateProps) {
  return (
    <div className={cn(
      "flex flex-col items-center justify-center py-16 px-4 text-center rounded-2xl bg-card border border-dashed border-border/80 transition-colors duration-200",
      className
    )}>
      <div className="w-14 h-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary mb-4 shadow-2xs">
        <Icon className="w-7 h-7" aria-hidden="true" />
      </div>
      <h3 className="text-base sm:text-lg font-bold text-foreground mb-1.5 tracking-tight">
        {title}
      </h3>
      <p className="text-xs sm:text-sm text-muted-foreground max-w-sm mb-6 leading-relaxed">
        {description}
      </p>
      {action && (
        <button
          type="button"
          onClick={action.onClick}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-xs sm:text-sm shadow-2xs transition-colors duration-200 cursor-pointer whitespace-nowrap"
        >
          {action.icon && <action.icon className="w-4 h-4 shrink-0" aria-hidden="true" />}
          <span>{action.label}</span>
        </button>
      )}
    </div>
  )
}
