import React, { useState, useEffect } from 'react';
import AdminLayout from '../../components/AdminLayout';
import { paperService } from '../../services/service';
import { notifyWarning } from '../../utils/notificationUtils';
import { 
  FiFileText, 
  FiClock, 
  FiCheckCircle, 
  FiXCircle, 
  FiRefreshCw,
  FiAlertCircle,
  FiInfo
} from 'react-icons/fi';
import './AdminPaperApproval.css';

const AdminPaperApproval = () => {
  const [papers, setPapers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(new Set());
  const [message, setMessage] = useState({ type: '', text: '' });
  const [selectedPaper, setSelectedPaper] = useState(null);
  const [adminMessage, setAdminMessage] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');

  useEffect(() => {
    loadPendingPapers();
  }, []);

  const loadPendingPapers = async () => {
    setLoading(true);
    try {
      const data = await paperService.getPendingPapersForApproval();
      setPapers(data);
    } catch (error) {
      setMessage({
        type: 'error',
        text: 'Failed to load pending papers: ' + error.message
      });
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async (paperId) => {
    if (processing.has(paperId)) return;

    const adminUserJson = localStorage.getItem('user');
    if (!adminUserJson) {
      const msg = 'Admin user information not found. Please log in again.';
      setMessage({ type: 'error', text: msg });
      notifyWarning(msg);
      return;
    }

    const adminUser = JSON.parse(adminUserJson);
    
    setProcessing(prev => new Set(prev).add(paperId));
    
    try {
      await paperService.approvePaper(paperId, adminUser.id, adminMessage);
      
      setPapers(prev => prev.filter(paper => paper.id !== paperId));
      
      setMessage({
        type: 'success',
        text: 'Paper approved successfully! Author will be notified.'
      });
      
      setSelectedPaper(null);
      setAdminMessage('');
      
      setTimeout(() => setMessage({ type: '', text: '' }), 3000);
    } catch (error) {
      setMessage({
        type: 'error',
        text: `Failed to approve paper: ${error.message}`
      });
    } finally {
      setProcessing(prev => {
        const updated = new Set(prev);
        updated.delete(paperId);
        return updated;
      });
    }
  };

  const handleReject = async (paperId) => {
    if (processing.has(paperId)) return;

    if (!rejectionReason.trim()) {
      setMessage({
        type: 'error',
        text: 'Please provide a rejection reason'
      });
      return;
    }

    const adminUserJson = localStorage.getItem('user');
    if (!adminUserJson) {
      const msg = 'Admin user information not found. Please log in again.';
      setMessage({ type: 'error', text: msg });
      notifyWarning(msg);
      return;
    }

    const adminUser = JSON.parse(adminUserJson);
    
    setProcessing(prev => new Set(prev).add(paperId));
    
    try {
      await paperService.rejectPaper(paperId, adminUser.id, rejectionReason);
      
      setPapers(prev => prev.filter(paper => paper.id !== paperId));
      
      setMessage({
        type: 'success',
        text: 'Paper rejected successfully! Author will be notified.'
      });
      
      setSelectedPaper(null);
      setRejectionReason('');
      
      setTimeout(() => setMessage({ type: '', text: '' }), 3000);
    } catch (error) {
      setMessage({
        type: 'error',
        text: `Failed to reject paper: ${error.message}`
      });
    } finally {
      setProcessing(prev => {
        const updated = new Set(prev);
        updated.delete(paperId);
        return updated;
      });
    }
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const renderPaperModal = () => {
    if (!selectedPaper) return null;

    return (
      <div className="paper-detail-overlay" onClick={() => setSelectedPaper(null)}>
        <div className="paper-detail-modal" onClick={e => e.stopPropagation()}>
          <div className="paper-detail-header">
            <h2 style={{ color: 'var(--royal-velvet)', fontWeight: '700' }}>Paper Details</h2>
            <button onClick={() => setSelectedPaper(null)} style={{ color: 'var(--royal-velvet)' }}>
              <FiXCircle size={24} />
            </button>
          </div>
          
          <div className="paper-detail-content">
            <div className="paper-info">
              <h3 style={{ color: 'var(--royal-velvet-light)' }}>
                <FiFileText size={18} /> Paper Information
              </h3>
              <p><strong>Title:</strong> {selectedPaper.title}</p>
              <p><strong>Journal:</strong> {selectedPaper.journal || 'Not specified'}</p>
              <p><strong>Year:</strong> {selectedPaper.year}</p>
              <p><strong>Upload Date:</strong> {formatDate(selectedPaper.uploadDate)}</p>
              <p><strong>File Size:</strong> {(selectedPaper.size / (1024 * 1024)).toFixed(2)} MB</p>
              
              <h3 style={{ color: 'var(--royal-velvet-light)', marginTop: '20px' }}>
                <FiFileText size={18} /> Authors
              </h3>
              <div className="authors-list">
                {selectedPaper.authors && selectedPaper.authors.length > 0 ? (
                  selectedPaper.authors.map((author, index) => (
                    <div key={index} className="author-item">
                      {typeof author === 'object' ? author.name : author}
                    </div>
                  ))
                ) : (
                  <p>No authors specified</p>
                )}
              </div>
              
              <h3 style={{ color: 'var(--royal-velvet-light)', marginTop: '20px' }}>
                <FiFileText size={18} /> Abstract
              </h3>
              <p style={{ whiteSpace: 'pre-wrap' }}>{selectedPaper.description || 'No abstract provided'}</p>
              
              {selectedPaper.tags && selectedPaper.tags.length > 0 && (
                <>
                  <h3 style={{ color: 'var(--royal-velvet-light)', marginTop: '20px' }}>
                    Keywords
                  </h3>
                  <div className="tags-list">
                    {selectedPaper.tags.map((tag, index) => (
                      <span key={index} className="tag-item">{tag}</span>
                    ))}
                  </div>
                </>
              )}

              <h3 style={{ color: 'var(--royal-velvet-light)', marginTop: '20px' }}>
                Your Message (Optional)
              </h3>
              <textarea
                className="admin-form-input"
                value={adminMessage}
                onChange={(e) => setAdminMessage(e.target.value)}
                placeholder="Add an optional message to include in the approval email..."
                rows={3}
              />

              <h3 style={{ color: 'var(--royal-velvet-light)', marginTop: '20px' }}>
                Rejection Reason (if rejecting)
              </h3>
              <textarea
                className="admin-form-input"
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                placeholder="Provide a clear reason for rejection..."
                rows={3}
              />
            </div>
            
            <div className="paper-actions">
              <button 
                className="admin-btn admin-btn-danger"
                onClick={() => handleReject(selectedPaper.id)}
                disabled={processing.has(selectedPaper.id)}
              >
                <FiXCircle size={16} /> {processing.has(selectedPaper.id) ? 'Processing...' : 'Reject Paper'}
              </button>
              <button 
                className="admin-btn admin-btn-success"
                onClick={() => handleApprove(selectedPaper.id)}
                disabled={processing.has(selectedPaper.id)}
              >
                <FiCheckCircle size={16} /> {processing.has(selectedPaper.id) ? 'Processing...' : 'Approve Paper'}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <AdminLayout activeTab="paper-approval">
      <div className="admin-paper-approval">
        <div className="admin-card-header">
          <h1 className="admin-card-title">
            <FiFileText size={24} />
            Paper Approval Management
          </h1>
          <button onClick={loadPendingPapers} className="admin-btn admin-btn-primary">
            <FiRefreshCw size={16} /> Refresh
          </button>
        </div>
        
        {message.text && (
          <div className={`admin-alert ${message.type === 'error' ? 'admin-alert-error' : 'admin-alert-success'}`}>
            {message.type === 'error' 
              ? <FiAlertCircle size={18} /> 
              : <FiCheckCircle size={18} />} 
            {message.text}
          </div>
        )}
        
        {loading ? (
          <div className="admin-loading">
            <div className="admin-loading-spinner"></div>
            <p>Loading pending papers...</p>
          </div>
        ) : papers.length === 0 ? (
          <div className="admin-card" style={{ textAlign: 'center', padding: '60px 20px' }}>
            <FiInfo size={40} color="var(--royal-velvet)" />
            <h2 style={{ margin: '15px 0 10px', color: 'var(--royal-velvet)' }}>No Pending Papers</h2>
            <p style={{ color: 'var(--text-light)' }}>All papers have been reviewed. There are no papers waiting for approval.</p>
          </div>
        ) : (
          <div className="admin-table">
            <table>
              <thead>
                <tr>
                  <th>Paper Title</th>
                  <th>Upload Date</th>
                  <th>Authors</th>
                  <th>Size</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {papers.map(paper => (
                  <tr key={paper.id}>
                    <td className="paper-title" title={paper.title}>{paper.title}</td>
                    <td>{formatDate(paper.uploadDate)}</td>
                    <td>{paper.authors && paper.authors.length > 0 ? paper.authors.length : '0'}</td>
                    <td>{(paper.size / (1024 * 1024)).toFixed(2)} MB</td>
                    <td>
                      <div className="action-buttons">
                        <button 
                          className="admin-btn admin-btn-primary"
                          style={{ padding: '6px 12px', fontSize: '12px' }}
                          onClick={() => setSelectedPaper(paper)}
                        >
                          Review & Decide
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      
      {renderPaperModal()}
    </AdminLayout>
  );
};

export default AdminPaperApproval;
