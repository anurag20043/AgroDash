import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import OrgLoginPage from './pages/OrgLoginPage';
import OrgDashboard from './pages/OrgDashboard';

export default function App() {
  const base = (import.meta.env.BASE_URL || '/').replace(/\/$/, '') || '/';
  return (
    <BrowserRouter basename={base}>
      <Routes>
        <Route path="/login" element={<OrgLoginPage />} />
        <Route path="/" element={<OrgDashboard />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
