/*
 * Purpose: React mount entrypoint for extension/sidepanel.html.
 * Main exports/functions: Renders <SidePanel /> into #root.
 * Connections: Imported by extension/sidepanel.html; imports SidePanel from ./SidePanel.tsx and ../styles/globals.css.
 * Assumptions/risks: Assumes #root element exists in sidepanel.html.
 */
import React from 'react';
import ReactDOM from 'react-dom/client';
import { SidePanel } from './SidePanel';
import '../styles/globals.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <SidePanel />
  </React.StrictMode>
);
