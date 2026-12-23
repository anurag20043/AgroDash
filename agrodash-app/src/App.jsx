import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import PortalHub from './pages/PortalHub';
import RoleAuthPage from './pages/RoleAuthPage';
import FarmerDashboard from './pages/FarmerDashboard';
import SupervisorDashboard from './pages/SupervisorDashboard';
import RiderDashboard from './pages/RiderDashboard';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<PortalHub />} />
        <Route path="/login/farmer" element={<RoleAuthPage portal="farmer" />} />
        <Route path="/login/supervisor" element={<RoleAuthPage portal="supervisor" />} />
        <Route path="/login/rider" element={<RoleAuthPage portal="rider" />} />
        <Route path="/farmer" element={<FarmerDashboard />} />
        <Route path="/supervisor" element={<SupervisorDashboard />} />
        <Route path="/rider" element={<RiderDashboard />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
