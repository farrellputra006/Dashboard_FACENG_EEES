import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import LoginPage from './components/LoginPage';
import DashboardView from './components/DashboardView';
import GlobalTopLoader from './components/GlobalTopLoader';
import RawDataConverterPage from './components/RawDataConverterPage';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <GlobalTopLoader />
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/raw-data-converter"
            element={
              <ProtectedRoute>
                <RawDataConverterPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <DashboardView />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <DashboardView />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
