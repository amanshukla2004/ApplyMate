/*
 * Purpose: React mount entrypoint for extension/options.html.
 * Main exports/functions: Renders <Options /> into #root.
 * Connections: Imported by extension/options.html; imports Options from ./Options.tsx and ../styles/globals.css.
 * Assumptions/risks: Assumes #root element exists in options.html.
 */
import React from 'react';
import ReactDOM from 'react-dom/client';
import { Options } from './Options';
import '../styles/globals.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Options />
  </React.StrictMode>
);
