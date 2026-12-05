/*
 * Purpose: Renders the decorative ambient backdrop mesh container behind extension UI surfaces.
 * Main exports/functions: Backdrop component.
 * Connections: Imported by Options.tsx, Popup.tsx, and SidePanel.tsx; styled by glass.css.
 * Assumptions/risks: Pure presentational component (hidden via CSS in calm/clean themes).
 */
import React from 'react';

export const Backdrop: React.FC = () => {
  return (
    <div className="backdrop" aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
    </div>
  );
};
