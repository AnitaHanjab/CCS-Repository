import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { 
  FiHome, 
  FiUsers, 
  FiClock, 
  FiFileText, 
  FiMenu,
  FiX,
  FiLogOut,
  FiUser,
  FiBookOpen,
  FiDatabase,
  FiFlag
} from 'react-icons/fi';
import './AdminLayout.css';
import ccsLogo from '../../icons/CCS LOGO.png';
const AdminLayout = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [user, setUser] = useState(null);
  // Removed sidebar toggle state - sidebar will always be open

  useEffect(() => {
    // Check if user is admin or moderator
    const userData = localStorage.getItem('user');
    if (!userData) {
      navigate('/signin');
      return;
    }
    
    try {
      const parsedUser = JSON.parse(userData);
      if (!['admin', 'moderator'].includes(parsedUser.role)) {
        navigate('/');
        return;
      }
      setUser(parsedUser);
    } catch (error) {
      navigate('/signin');
    }
  }, [navigate]);

  const handleLogout = () => {
    localStorage.removeItem('user');
    navigate('/signin');
  };

  const navigationItems = user?.role === 'admin' ? [
    {
      path: '/admin/dashboard',
      name: 'Dashboard',
      icon: FiHome
    },
    {
      path: '/admin/manage-users',
      name: 'Manage Users',
      icon: FiUsers
    },
    {
      path: '/admin/pending-approvals',
      name: 'Pending Approvals',
      icon: FiClock
    },
    {
      path: '/admin/paper-approval',
      name: 'Paper Approval',
      icon: FiFileText
    },
    {
      path: '/admin/paper-requests',
      name: 'Paper Requests',
      icon: FiFileText
    },
    {
      path: '/admin/manage-papers',
      name: 'Manage Papers',
      icon: FiFileText
    }
  ] : [
    {
      path: '/admin/dashboard',
      name: 'Dashboard',
      icon: FiHome
    },
    {
      path: '/admin/paper-approval',
      name: 'Paper Approval',
      icon: FiFileText
    },
    {
      path: '/admin/paper-requests',
      name: 'Paper Requests',
      icon: FiFileText
    },
    {
      path: '/admin/manage-papers',
      name: 'Manage Papers',
      icon: FiFileText
    },
    {
      path: '/admin/flagged-submissions',
      name: 'Flagged Submissions',
      icon: FiFlag
    }
  ];

  if (!user) {
    return (
      <div className="admin-loading">
        <div className="admin-loading-spinner"></div>
        <p>Loading admin panel...</p>
      </div>
    );
  }

  return (
    <div className="admin-layout">
      {/* Sidebar */}
      <div className="admin-sidebar open">
        <div className="admin-sidebar-header">
          <div className="admin-logo">
            <img src={ccsLogo} alt="CCS" className="admin-logo-img" />
            <h2>{user?.role === 'admin' ? 'CCS Admin' : 'CCS Moderator'}</h2>
          </div>
          {/* Toggle button removed */}
        </div>

        <nav className="admin-nav">
          {navigationItems.map((item) => {
            const IconComponent = item.icon;
            return (
              <button
                key={item.path}
                className={`admin-nav-item ${location.pathname === item.path ? 'active' : ''}`}
                onClick={() => navigate(item.path)}
              >
                <span className="nav-icon">
                  <IconComponent size={20} />
                </span>
                <span className="nav-label">{item.name}</span>
              </button>
            );
          })}
        </nav>

        <div className="admin-sidebar-footer">
          <div className="admin-user-info">
            <div className="user-avatar">
              <FiUser size={20} />
            </div>
            <div className="user-details">
              <p className="user-email">{user.email}</p>
              <p className="user-role">{user.role === 'admin' ? 'Administrator' : 'Moderator'}</p>
            </div>
          </div>
          <button className="logout-btn" onClick={handleLogout} title="Logout">
            <FiLogOut size={16} />
            <span>Logout</span>
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="admin-main sidebar-open">
        <div className="admin-content">
          {children}
        </div>
      </div>
    </div>
  );
};

export default AdminLayout;
