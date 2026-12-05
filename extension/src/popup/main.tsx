/*
 * Purpose: React mount entrypoint for extension/popup.html.
 * Main exports/functions: Renders <Popup /> into #root.
 * Connections: Imported by extension/popup.html; imports Popup from ./Popup.tsx and ../styles/globals.css.
 * Assumptions/risks: Assumes #root element exists in popup.html.
 */
import React from 'react';
import ReactDOM from 'react-dom/client';
import { Popup } from './Popup';
import '../styles/globals.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Popup />
  </React.StrictMode>
);
