/*
 * Purpose: Compact interactive pill/chip button used for skill tags and filter selections.
 * Main exports/functions: ChipProps interface, Chip component.
 * Connections: Imported by Options views (e.g. SkillsView, SavedJobsView, SidePanel); styled via components.css.
 * Assumptions/risks: Pure presentational wrapper over HTMLButtonElement.
 */
import React from 'react';

export interface ChipProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
}

export const Chip: React.FC<ChipProps> = ({ active = false, children, className = '', ...props }) => {
  return (
    <button
      type="button"
      className={`chip ${className}`.trim()}
      aria-pressed={active}
      {...props}
    >
      {children}
    </button>
  );
};
