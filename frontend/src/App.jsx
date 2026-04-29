import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import Homepage from './pages/Homepage';
import SignIn from './pages/SignIn';
import Register from './pages/Register';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import ManagePapers from './pages/ManagePapers';
import AdminDashboard from './pages/admin/AdminDashboard';
import AdminManagePapers from './pages/admin/AdminManagePapers';
import AdminManageUsers from './pages/admin/AdminManageUsers';
import AdminPendingApprovals from './pages/admin/AdminPendingApprovals';
import AdminPaperRequests from './pages/admin/AdminPaperRequests';
import AdminPaperApproval from './pages/admin/AdminPaperApproval';
import './App.css';

function App() {
  return (
    <Router>
      <div className="App">
        <Routes>
          <Route path="/" element={<Homepage />} />
          <Route path="/signin" element={<SignIn />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password/:token" element={<ResetPassword />} />
          
          {/* User Routes */}
          <Route path="/manage-papers" element={<ManagePapers />} />
          
          {/* Admin Routes */}
          <Route path="/admin/dashboard" element={<AdminDashboard />} />
          <Route path="/admin/manage-papers" element={<AdminManagePapers />} />
          <Route path="/admin/manage-users" element={<AdminManageUsers />} />
          <Route path="/admin/pending-approvals" element={<AdminPendingApprovals />} />
          <Route path="/admin/paper-approval" element={<AdminPaperApproval />} />
          <Route path="/admin/paper-requests" element={<AdminPaperRequests />} />
        </Routes>
        <ToastContainer
          position="top-right"
          autoClose={3000}
          hideProgressBar={false}
          newestOnTop={true}
          closeOnClick
          rtl={false}
          pauseOnFocusLoss
          draggable
          pauseOnHover
        />
      </div>
    </Router>
  );
}

export default App;
