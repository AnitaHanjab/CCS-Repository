import React, { useState, useEffect } from 'react';
import { 
  FiFileText, 
  FiFlag, 
  FiDownload, 
  FiBookOpen,
  FiZap,
  FiActivity,
  FiUsers
} from 'react-icons/fi';
import { paperService } from '../../services/service';

const ModeratorDashboard = () => {
  const [stats, setStats] = useState({
    totalPapers: 0,
    totalCitations: 0,
    totalDownloads: 0,
    pendingRequests: 0,
    flaggedSubmissions: 0
  });
  const [recentSubmissions, setRecentSubmissions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchDashboardData = async () => {
      setLoading(true);
      try {
        const [papersData, statsData] = await Promise.all([
          paperService.getAllPapers(),
          paperService.adminGetPaperStats()
        ]);
        
        // Take only the 5 most recent papers
        const recent = (papersData || []).slice(0, 5);
        setRecentSubmissions(recent);
        
        if (statsData) {
          setStats({
            totalPapers: statsData.totalPapers || papersData.length || 0,
            totalCitations: statsData.totalCitations || 0,
            totalDownloads: statsData.totalDownloads || 0,
            pendingRequests: statsData.pendingRequests || 0,
            flaggedSubmissions: statsData.flaggedSubmissions || 0
          });
        } else if (papersData) {
          setStats(prev => ({
            ...prev,
            totalPapers: papersData.length
          }));
        }
      } catch (error) {
        console.error("Error fetching moderator dashboard data:", error);
      } finally {
        setLoading(false);
      }
    };
    fetchDashboardData();
  }, []);

  return (
    <div className="moderator-dashboard">
      <div className="dashboard-header">
        <h1 className="dashboard-title">
          <FiActivity size={24} style={{ color: 'var(--royal-velvet)', marginRight: '10px' }} />
          Moderator Dashboard
        </h1>
      </div>

      {/* Statistics Cards */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon-wrapper">
            <FiFileText size={24} />
          </div>
          <div className="stat-info">
            <h2 className="stat-value">{stats.totalPapers}</h2>
            <p className="stat-label">Total Papers</p>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon-wrapper">
            <FiBookOpen size={24} />
          </div>
          <div className="stat-info">
            <h2 className="stat-value">{stats.totalCitations}</h2>
            <p className="stat-label">Total Citations</p>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon-wrapper">
            <FiDownload size={24} />
          </div>
          <div className="stat-info">
            <h2 className="stat-value">{stats.totalDownloads}</h2>
            <p className="stat-label">Total Downloads</p>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon-wrapper">
            <FiFileText size={24} />
          </div>
          <div className="stat-info">
            <h2 className="stat-value">{stats.pendingRequests}</h2>
            <p className="stat-label">Pending Paper Requests</p>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon-wrapper">
            <FiFlag size={24} />
          </div>
          <div className="stat-info">
            <h2 className="stat-value">{stats.flaggedSubmissions}</h2>
            <p className="stat-label">Flagged Submissions</p>
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="admin-card">
        <div className="admin-card-header">
          <h2 className="admin-card-title">
            <FiZap size={20} />
            Quick Actions
          </h2>
        </div>
        <div className="quick-actions-row">
          <button 
            className="moderator-btn action-red"
            onClick={() => window.location.href = '/admin/paper-requests'}
          >
            <FiUsers size={16} /> Approve Paper Requests
          </button>
          <button 
            className="moderator-btn action-brown"
            onClick={() => window.location.href = '/admin/manage-papers'}
          >
            <FiFileText size={16} /> Manage Papers
          </button>
        </div>
      </div>

      {/* Recent Submissions */}
      <div className="admin-card">
        <div className="admin-card-header">
          <h2 className="admin-card-title" style={{ color: 'var(--royal-velvet)' }}>Recent Submissions</h2>
        </div>
        <div className="admin-table">
          <table className="moderator-table">
            <thead>
              <tr>
                <th>TITLE</th>
                <th>CATEGORY</th>
                <th>SUBMITTED BY</th>
                <th>SUBMITTED AT</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="4" style={{ textAlign: 'center', padding: '30px' }}>
                    <div className="admin-loading-spinner" style={{ margin: '0 auto' }}></div>
                    <p style={{ marginTop: '10px', color: '#666' }}>Loading submissions...</p>
                  </td>
                </tr>
              ) : recentSubmissions.length === 0 ? (
                <tr>
                  <td colSpan="4" style={{ textAlign: 'center', padding: '30px', color: '#666' }}>
                    No recent submissions found.
                  </td>
                </tr>
              ) : (
                recentSubmissions.map((sub, index) => {
                  const category = sub.tags && sub.tags.length > 0 ? sub.tags[0] : 'Research';
                  const author = sub.authors && sub.authors.length > 0 
                    ? (typeof sub.authors[0] === 'object' ? sub.authors[0].name : sub.authors[0])
                    : 'Unknown';
                  const date = sub.uploadDate ? new Date(sub.uploadDate).toLocaleDateString('en-US', {
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric'
                  }) : 'N/A';

                  return (
                    <tr key={index}>
                      <td className="submission-title">{sub.title}</td>
                      <td>{category}</td>
                      <td>{author}</td>
                      <td>{date}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <style>{`
        .moderator-dashboard {
          padding: 10px;
        }
        
        .dashboard-header {
          margin-bottom: 25px;
        }
        
        .dashboard-title {
          font-size: 24px;
          font-weight: bold;
          color: var(--royal-velvet);
          display: flex;
          align-items: center;
        }

        .stats-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
          gap: 20px;
          margin-bottom: 30px;
        }

        .stat-card {
          background: white;
          padding: 24px 20px;
          border-radius: 12px;
          border-left: 4px solid var(--royal-velvet);
          box-shadow: 0 4px 12px rgba(128, 0, 0, 0.08);
          display: flex;
          align-items: flex-start;
          position: relative;
          overflow: hidden;
          transition: transform 0.3s ease;
        }

        .stat-card:hover {
          transform: translateY(-5px);
        }

        .stat-card::after {
          content: '';
          position: absolute;
          top: -20px;
          right: -20px;
          width: 80px;
          height: 80px;
          background: var(--royal-velvet-bg);
          border-radius: 50%;
          opacity: 0.5;
        }

        .stat-icon-wrapper {
          color: var(--royal-velvet);
          margin-right: 15px;
          z-index: 1;
          background: var(--royal-velvet-bg);
          padding: 10px;
          border-radius: 10px;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .stat-info {
          z-index: 1;
        }

        .stat-value {
          font-size: 32px;
          font-weight: 800;
          color: var(--royal-velvet);
          margin: 0;
          line-height: 1.2;
        }

        .stat-label {
          font-size: 14px;
          color: #666;
          margin: 5px 0 0 0;
          font-weight: 500;
        }

        .quick-actions-row {
          display: flex;
          gap: 15px;
          flex-wrap: wrap;
        }

        .moderator-btn {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 12px 24px;
          border-radius: 8px;
          border: none;
          color: white;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.3s ease;
          box-shadow: 0 4px 15px rgba(0,0,0,0.1);
        }

        .action-orange {
          background: linear-gradient(135deg, #d35400, #e67e22);
        }

        .action-red {
          background: linear-gradient(135deg, #c0392b, #e74c3c);
        }

        .action-brown {
          background: linear-gradient(135deg, #784212, #af601a);
        }

        .moderator-btn:hover {
          transform: translateY(-2px);
          box-shadow: 0 6px 20px rgba(0,0,0,0.2);
        }

        .moderator-table {
          width: 100%;
          border-collapse: collapse;
        }

        .moderator-table th {
          background: #fdf2f2;
          color: var(--royal-velvet);
          font-size: 12px;
          font-weight: 700;
          text-align: left;
          padding: 15px;
          border-bottom: 2px solid var(--royal-velvet-bg);
        }

        .moderator-table td {
          padding: 15px;
          border-bottom: 1px solid #eee;
          font-size: 14px;
          color: #444;
        }

        .submission-title {
          font-weight: 600;
          color: #2c2c54;
        }

        .status-pill {
          padding: 6px 12px;
          border-radius: 20px;
          font-size: 11px;
          font-weight: 700;
          text-transform: uppercase;
          display: inline-block;
        }

        .pill-published {
          background: #f3faf7;
          color: #28a745;
          border: 1px solid #d4edda;
        }

        .pill-pending {
          background: #f8f9fa;
          color: #666;
          border: 1px solid #e9ecef;
        }

        .admin-loading-spinner {
          width: 30px;
          height: 30px;
          border: 3px solid #f3f3f3;
          border-top: 3px solid var(--royal-velvet);
          border-radius: 50%;
          animation: spin 1s linear infinite;
        }

        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }

        @media (max-width: 1200px) {
          .stats-grid {
            grid-template-columns: repeat(3, 1fr);
          }
        }

        @media (max-width: 992px) {
          .stats-grid {
            grid-template-columns: repeat(2, 1fr);
          }
        }

        @media (max-width: 576px) {
          .stats-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
};

export default ModeratorDashboard;
