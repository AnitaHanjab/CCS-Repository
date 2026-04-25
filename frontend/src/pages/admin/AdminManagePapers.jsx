import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  FiEdit, 
  FiTrash2, 
  FiDownload, 
  FiSearch, 
  FiBook, 
  FiCalendar, 
  FiUsers, 
  FiTag,
  FiExternalLink,
  FiFileText,
  FiThumbsUp,
  FiThumbsDown,
  FiMessageCircle,
  FiX,
  FiXCircle,
  FiAlertCircle,
  FiCheck,
  FiBarChart,
  FiFilter,
  FiRefreshCw
} from 'react-icons/fi';
import AdminLayout from '../../components/AdminLayout';
import CustomSelect from '../../components/CustomSelect';
import { paperService } from '../../services/service';

const AdminManagePapers = () => {
  const navigate = useNavigate();
  const [papers, setPapers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [stats, setStats] = useState({});
  const [searchTerm, setSearchTerm] = useState('');
  const [filterBy, setFilterBy] = useState('all'); // all, title, author, journal, year
  const [selectedSDG, setSelectedSDG] = useState(null); // Selected SDG filter
  const [sortBy, setSortBy] = useState('newest'); // newest, oldest, title, journal, size
  const [selectedPaper, setSelectedPaper] = useState(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [paperToDelete, setPaperToDelete] = useState(null);
  const [editForm, setEditForm] = useState({
    title: '',
    description: '',
    journal: '',
    year: '',
    publisher: '',
    authors: [],
    tags: [],
    sdgs: [],
    doi: '',
    isPublished: false,
    references: '',
    conferenceProceeding: false
  });
  const [editLoading, setEditLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState(''); // success, error, info

  const sdgOptions = [
    { id: 1, name: "No Poverty" },
    { id: 2, name: "Zero Hunger" },
    { id: 3, name: "Good Health and Well-being" },
    { id: 4, name: "Quality Education" },
    { id: 5, name: "Gender Equality" },
    { id: 6, name: "Clean Water and Sanitation" },
    { id: 7, name: "Affordable and Clean Energy" },
    { id: 8, name: "Decent Work and Economic Growth" },
    { id: 9, name: "Industry, Innovation and Infrastructure" },
    { id: 10, name: "Reduced Inequality" },
    { id: 11, name: "Sustainable Cities and Communities" },
    { id: 12, name: "Responsible Consumption and Production" },
    { id: 13, name: "Climate Action" },
    { id: 14, name: "Life Below Water" },
    { id: 15, name: "Life on Land" },
    { id: 16, name: "Peace and Justice Strong Institutions" },
    { id: 17, name: "Partnerships to achieve the Goal" }
  ];

  const normalizeSDG = (sdg) => {
    let sdgVal = typeof sdg === 'object' ? (sdg.id || sdg.name) : sdg;
    if (typeof sdgVal === 'number' || (typeof sdgVal === 'string' && /^\d+$/.test(sdgVal))) {
      const num = parseInt(sdgVal, 10);
      const sdgInfo = sdgOptions.find(s => s.id === num);
      if (sdgInfo) {
        return `${num}: ${sdgInfo.name}`;
      }
    }
    return String(sdgVal);
  };

  // Check if user is admin or moderator
  const checkAdminAccess = () => {
    const user = localStorage.getItem('user');
    if (!user) {
      navigate('/signin');
      return false;
    }
    
    try {
      const userData = JSON.parse(user);
      if (!['admin', 'moderator'].includes(userData.role)) {
        navigate('/');
        return false;
      }
      return true;
    } catch (error) {
      navigate('/signin');
      return false;
    }
  };

  // Show message with auto-hide
  const showMessage = (text, type = 'info') => {
    setMessage(text);
    setMessageType(type);
    setTimeout(() => {
      setMessage('');
      setMessageType('');
    }, 5000);
  };

  // Load all papers and statistics
  const loadData = async (showLoader = true, search = searchTerm) => {
    if (!checkAdminAccess()) return;
    
    if (showLoader) {
      setLoading(true);
    } else {
      setRefreshing(true);
    }
    
    try {
      const [papersData, statsData] = await Promise.all([
        paperService.getAllPapers(search),
        paperService.adminGetPaperStats()
      ]);
      
      setPapers(papersData || []);
      setStats({
        ...(statsData || {}),
        totalPapers: statsData?.totalPapers || papersData?.length || 0
      });
      
      if (!showLoader && !search) {
        // Only show success message if it was a manual refresh, not a search
        showMessage('Data refreshed successfully', 'success');
      }
    } catch (error) {
      console.error('Error loading data:', error);
      showMessage('Error loading data: ' + (error.message || 'Unknown error'), 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // Initial load
  useEffect(() => {
    // Only load if not triggered by the searchTerm effect yet
    loadData(true, searchTerm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced search effect
  useEffect(() => {
    const timer = setTimeout(() => {
      // Don't show loading overlay for search typing, just the refresh indicator
      loadData(false, searchTerm);
    }, 500);
    
    return () => clearTimeout(timer);
  }, [searchTerm]);

  // Filter and sort papers
  const getFilteredAndSortedPapers = () => {
    let filtered = [...papers];

    // Apply SDG filter
    if (selectedSDG) {
      filtered = filtered.filter(paper => 
        paper.sdgs && paper.sdgs.some(sdg => normalizeSDG(sdg) === String(selectedSDG))
      );
    }

    // Apply search filter
    if (searchTerm) {
      filtered = filtered.filter(paper => {
        const searchLower = searchTerm.toLowerCase();
        
        switch (filterBy) {
          case 'title':
            return paper.title?.toLowerCase().includes(searchLower);
          case 'author':
            return paper.authors?.some(author => 
              typeof author === 'object' 
                ? author.name?.toLowerCase().includes(searchLower)
                : String(author).toLowerCase().includes(searchLower)
            );
          case 'journal':
            return paper.journal?.toLowerCase().includes(searchLower);
          case 'year':
            return paper.year?.toString().includes(searchTerm);
          default: // 'all'
            return (
              paper.title?.toLowerCase().includes(searchLower) ||
              paper.description?.toLowerCase().includes(searchLower) ||
              paper.journal?.toLowerCase().includes(searchLower) ||
              paper.year?.toString().includes(searchTerm) ||
              paper.authors?.some(author => 
                typeof author === 'object' 
                  ? author.name?.toLowerCase().includes(searchLower)
                  : String(author).toLowerCase().includes(searchLower)
              )
            );
        }
      });
    }

    // Apply sorting
    filtered.sort((a, b) => {
      switch (sortBy) {
        case 'oldest':
          return new Date(a.uploadDate) - new Date(b.uploadDate);
        case 'title':
          return (a.title || '').localeCompare(b.title || '');
        case 'journal':
          return (a.journal || '').localeCompare(b.journal || '');
        case 'size':
          return (b.size || 0) - (a.size || 0);
        default: // 'newest'
          return new Date(b.uploadDate) - new Date(a.uploadDate);
      }
    });

    return filtered;
  };

  // Handle delete paper - show confirmation modal
  const handleDeleteClick = (paper) => {
    setPaperToDelete(paper);
    setShowDeleteModal(true);
  };

  // Confirm delete paper
  const confirmDelete = async () => {
    if (!paperToDelete) return;

    try {
      await paperService.adminDeletePaper(paperToDelete.id);
      showMessage('Paper deleted successfully', 'success');
      setShowDeleteModal(false);
      setPaperToDelete(null);
      loadData(false); // Refresh without loading screen
    } catch (error) {
      console.error('Error deleting paper:', error);
      showMessage('Error deleting paper: ' + (error.message || 'Unknown error'), 'error');
    }
  };

  // Handle edit paper
  const handleEditClick = (paper) => {
    setSelectedPaper(paper);
    setEditForm({
      title: paper.title || '',
      description: paper.description || '',
      journal: paper.journal || '',
      year: paper.year || '',
      publisher: paper.publisher || '',
      authors: paper.authors || [],
      tags: paper.tags || [],
      sdgs: paper.sdgs || [],
      doi: paper.doi || '',
      isPublished: paper.isPublished || false,
      references: paper.references || '',
      conferenceProceeding: paper.conferenceProceeding || false
    });
    setShowEditModal(true);
  };

  // Handle save edit
  const handleSaveEdit = async () => {
    if (!selectedPaper) return;

    setEditLoading(true);
    try {
      await paperService.adminUpdatePaper(selectedPaper.id, editForm);
      showMessage('Paper updated successfully', 'success');
      setShowEditModal(false);
      setSelectedPaper(null);
      loadData(false); // Refresh without loading screen
    } catch (error) {
      console.error('Error updating paper:', error);
      showMessage('Error updating paper: ' + (error.message || 'Unknown error'), 'error');
    } finally {
      setEditLoading(false);
    }
  };

  // Handle download paper
  const handleDownload = async (paper) => {
    try {
      const user = JSON.parse(localStorage.getItem('user'));
      if (!user || !user.id) {
        showMessage('Please sign in to download papers', 'error');
        return;
      }

      // Check if user is admin or moderator
      if (!['admin', 'moderator'].includes(user.role)) {
        showMessage('Admin or moderator role required to download papers', 'error');
        return;
      }

      showMessage('Starting download...', 'info');
      
      // Call the download service
      const response = await paperService.downloadPaper(paper.id, user.id);
      
      // Check if response is valid
      if (!response || !response.data) {
        throw new Error('Invalid response from server');
      }

      // Get content type from headers
      const contentType = response.headers['content-type'] || 
                         response.headers['Content-Type'] || 
                         'application/pdf';
      
      // Create blob and download
      const blob = new Blob([response.data], { type: contentType });
      
      // Check if blob is valid
      if (blob.size === 0) {
        throw new Error('Downloaded file is empty');
      }

      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      
      // Generate filename - prefer paper filename, fallback to title
      let filename = paper.filename;
      if (!filename) {
        const cleanTitle = paper.title ? paper.title.replace(/[^a-z0-9]/gi, '_').toLowerCase() : 'paper';
        const extension = contentType.includes('pdf') ? 'pdf' : 'docx';
        filename = `${cleanTitle}.${extension}`;
      }
      
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      
      showMessage('Download completed successfully', 'success');
    } catch (error) {
      console.error('Error downloading paper:', error);
      let errorMessage = 'Download failed';
      
      if (error.response) {
        // Server responded with error status
        if (error.response.status === 403) {
          errorMessage = 'Access denied. Admin privileges are required to download papers.';
        } else if (error.response.status === 404) {
          errorMessage = 'Paper file not found on server.';
        } else if (error.response.data && error.response.data.message) {
          errorMessage = error.response.data.message;
        }
      } else if (error.message) {
        errorMessage = error.message;
      }
      
      showMessage(errorMessage, 'error');
    }
  };

  // Utility functions
  const formatFileSize = (bytes) => {
    if (!bytes || bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'Unknown';
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  const formatAuthors = (authors) => {
    if (!authors || authors.length === 0) return 'No authors';
    return authors.map(author => 
      typeof author === 'object' 
        ? author.name || 'Unknown Author'
        : String(author) || 'Unknown Author'
    ).join(', ');
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'approved': return '#28a745';
      case 'pending': return '#ffc107';
      case 'rejected': return '#dc3545';
      default: return '#6c757d';
    }
  };

  // Get filtered papers
  const filteredPapers = getFilteredAndSortedPapers();

  // Main content renderer
  const renderContent = () => {
    if (loading) {
      return (
        <div className="admin-loading">
          <div className="admin-loading-spinner"></div>
          <p>Loading papers...</p>
        </div>
      );
    }

    return (
      <>
        {/* Header */}
        <div className="admin-card-header">
          <h1 className="admin-card-title">
            <FiFileText size={24} />
            Manage Papers
          </h1>
          <div style={styles.headerActions}>
            <button
              onClick={() => loadData(false)}
              className="admin-btn admin-btn-primary"
              disabled={refreshing}
              title="Refresh data"
            >
              <FiRefreshCw className={refreshing ? 'spinning' : ''} />
              {refreshing ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>
        </div>

        {/* Statistics Cards */}
        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-icon">
              <FiBarChart size={28} />
            </div>
            <div className="stat-number">{stats.totalPapers || 0}</div>
            <div className="stat-label">Total Papers</div>
          </div>
          <div className="stat-card">
            <div className="stat-icon">
              <FiFileText size={28} />
            </div>
            <div className="stat-number">{formatFileSize(stats.totalSize || 0)}</div>
            <div className="stat-label">Total Size</div>
          </div>
          <div className="stat-card">
            <div className="stat-icon">
              <FiCalendar size={28} />
            </div>
            <div className="stat-number">{stats.recentPapers?.length || 0}</div>
            <div className="stat-label">Recent Uploads</div>
          </div>
          <div className="stat-card">
            <div className="stat-icon">
              <FiThumbsUp size={28} />
            </div>
            <div className="stat-number">
              {papers.reduce((sum, paper) => sum + (paper.likes || 0) + (paper.comments || 0), 0)}
            </div>
            <div className="stat-label">Total Engagement</div>
          </div>
        </div>

        {/* SDG Breakdown */}
        {stats.sdgBreakdown && stats.sdgBreakdown.length > 0 && (
          <div className="admin-card" style={{ marginBottom: '24px' }}>
            <div className="admin-card-header">
              <h2 className="admin-card-title">
                <FiBarChart size={20} />
                Papers by Sustainable Development Goals (SDG)
              </h2>
              {selectedSDG && (
                <button 
                  className="admin-btn admin-btn-secondary" 
                  onClick={() => setSelectedSDG(null)}
                  style={{ padding: '4px 8px', fontSize: '12px' }}
                >
                  Clear Filter
                </button>
              )}
            </div>
            <div className="sdg-breakdown">
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
                {stats.sdgBreakdown.map((sdg, index) => (
                  <div 
                    key={index} 
                    onClick={() => setSelectedSDG(selectedSDG === sdg.id ? null : sdg.id)}
                    style={{ 
                      padding: '12px', 
                      backgroundColor: selectedSDG === sdg.id ? 'var(--royal-velvet)' : '#f5f5f5', 
                      border: selectedSDG === sdg.id ? '2px solid var(--royal-velvet)' : '2px solid transparent',
                      borderRadius: '5px', 
                      textAlign: 'center',
                      cursor: 'pointer',
                      transition: 'all 0.2s ease',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: selectedSDG === sdg.id ? 'white' : 'var(--text-dark)'
                    }}
                  >
                    <div style={{ fontSize: '14px', fontWeight: 'bold', color: selectedSDG === sdg.id ? 'white' : 'var(--royal-velvet)' }}>
                      SDG {sdg.id}
                    </div>
                    <div style={{ fontSize: '24px', fontWeight: 'bold', margin: '4px 0' }}>
                      {sdg.count}
                    </div>
                    <div style={{ fontSize: '12px', color: selectedSDG === sdg.id ? '#e0e0e0' : '#666' }}>Papers</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Search and Filter Controls */}
        <div className="admin-card" style={{ padding: '20px' }}>
          <div style={styles.controlsContainer}>
            <div style={styles.searchContainer}>
              <FiSearch style={styles.searchIcon} />
              <input
                type="text"
                placeholder="Search papers..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="admin-form-input"
                style={{ paddingLeft: '40px' }}
              />
            </div>
            
            <div style={styles.filterContainer}>
              <CustomSelect
                options={[
                  { value: 'all', label: 'All Fields' },
                  { value: 'title', label: 'Title' },
                  { value: 'author', label: 'Author' },
                  { value: 'journal', label: 'Journal' },
                  { value: 'year', label: 'Year' }
                ]}
                value={filterBy}
                onChange={(e) => setFilterBy(e.target.value)}
                style={{ width: '180px' }}
              />
              
              <CustomSelect
                options={[
                  { value: 'newest', label: 'Newest First' },
                  { value: 'oldest', label: 'Oldest First' },
                  { value: 'title', label: 'Title A-Z' },
                  { value: 'journal', label: 'Journal A-Z' },
                  { value: 'size', label: 'Largest First' }
                ]}
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                style={{ width: '180px' }}
              />
            </div>
          </div>

          {/* Message Display */}
          {message && (
            <div className={`admin-alert ${messageType === 'error' ? 'admin-alert-error' : messageType === 'success' ? 'admin-alert-success' : 'admin-alert-info'}`}>
              {messageType === 'success' && <FiCheck style={styles.messageIcon} />}
              {messageType === 'error' && <FiX style={styles.messageIcon} />}
              <span style={{ marginLeft: '8px' }}>{message}</span>
            </div>
          )}
        </div>

        {/* Papers List */}
        <div style={styles.papersContainer}>
          {filteredPapers.length === 0 ? (
            <div className="admin-card" style={{ textAlign: 'center', padding: '60px 20px' }}>
              <FiFileText size={64} color="var(--medium-gray)" style={{ marginBottom: '20px' }} />
              <h3 style={{ fontSize: '24px', fontWeight: 'bold', color: 'var(--royal-velvet)', margin: '0 0 12px 0' }}>
                {searchTerm ? 'No papers found' : 'No papers uploaded yet'}
              </h3>
              <p style={{ color: 'var(--text-light)', maxWidth: '400px', margin: '0 auto' }}>
                {searchTerm 
                  ? 'Try adjusting your search terms or filters'
                  : 'Papers uploaded by users will appear here'
                }
              </p>
            </div>
          ) : (
            <div style={styles.papersGrid}>
              {filteredPapers.map(paper => (
                <div key={paper.id} className="admin-card" style={{ marginBottom: '24px' }}>
                  <div style={styles.paperHeader}>
                    <h3 className="admin-card-title" style={{ fontSize: '20px' }}>{paper.title}</h3>
                    <div style={styles.paperActions}>
                      <button
                        onClick={() => handleDownload(paper)}
                        className="admin-btn admin-btn-primary"
                        style={{ padding: '8px', minWidth: '40px' }}
                        title="Download paper"
                      >
                        <FiDownload />
                      </button>
                      <button
                        onClick={() => handleEditClick(paper)}
                        className="admin-btn admin-btn-warning"
                        style={{ padding: '8px', minWidth: '40px' }}
                        title="Edit paper"
                      >
                        <FiEdit />
                      </button>
                      <button
                        onClick={() => handleDeleteClick(paper)}
                        className="admin-btn admin-btn-danger"
                        style={{ padding: '8px', minWidth: '40px' }}
                        title="Delete paper"
                      >
                        <FiTrash2 />
                      </button>
                    </div>
                  </div>

                  <p style={styles.paperDescription}>{paper.description}</p>

                  <div style={styles.paperMeta}>
                    <div style={styles.metaRow}>
                      <span style={styles.metaLabel}>
                        <FiBook /> Journal:
                      </span>
                      <span style={styles.metaValue}>{paper.journal || 'N/A'}</span>
                    </div>
                    <div style={styles.metaRow}>
                      <span style={styles.metaLabel}>
                        <FiCalendar /> Year:
                      </span>
                      <span style={styles.metaValue}>{paper.year || 'N/A'}</span>
                    </div>
                    <div style={styles.metaRow}>
                      <span style={styles.metaLabel}>
                        <FiUsers /> Authors:
                      </span>
                      <span style={styles.metaValue}>{formatAuthors(paper.authors)}</span>
                    </div>
                    <div style={styles.metaRow}>
                      <span style={styles.metaLabel}>Size:</span>
                      <span style={styles.metaValue}>{formatFileSize(paper.size)}</span>
                    </div>
                    <div style={styles.metaRow}>
                      <span style={styles.metaLabel}>Uploaded:</span>
                      <span style={styles.metaValue}>{formatDate(paper.uploadDate)}</span>
                    </div>
                  </div>

                  {paper.tags && paper.tags.length > 0 && (
                    <div style={styles.tagsContainer}>
                      {paper.tags.map((tag, index) => (
                        <span key={`tag-${index}`} className="status-badge status-approved" style={{ fontSize: '11px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <FiTag size={10} /> {tag}
                        </span>
                      ))}
                    </div>
                  )}

                  {paper.sdgs && paper.sdgs.length > 0 && (
                    <div style={{...styles.tagsContainer, marginTop: '-8px'}}>
                      {paper.sdgs.map((sdg, index) => {
                        const sdgVal = normalizeSDG(sdg);
                        return (
                          <span key={`sdg-${index}`} style={{ 
                            fontSize: '11px', 
                            display: 'flex', 
                            alignItems: 'center', 
                            gap: '4px',
                            backgroundColor: 'var(--royal-velvet-bg)',
                            color: 'var(--royal-velvet)',
                            padding: '4px 8px',
                            borderRadius: '12px',
                            fontWeight: '500',
                            border: '1px solid rgba(128, 0, 0, 0.2)'
                          }}>
                            SDG {sdgVal}
                          </span>
                        );
                      })}
                    </div>
                  )}

                  <div style={styles.paperStats}>
                    <span style={styles.statItem}>
                      <FiThumbsUp /> {paper.likes || 0}
                    </span>
                    <span style={styles.statItem}>
                      <FiThumbsDown /> {paper.dislikes || 0}
                    </span>
                    <span style={styles.statItem}>
                      <FiMessageCircle /> {paper.comments || 0}
                    </span>
                    {paper.doi && (
                      <span style={styles.statItem}>
                        <FiExternalLink /> DOI
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </>
    );
  };

  // Edit Modal
  const renderEditModal = () => {
    if (!showEditModal || !selectedPaper) return null;

    return (
      <div className="request-detail-overlay" onClick={() => setShowEditModal(false)}>
        <div className="request-detail-modal" onClick={e => e.stopPropagation()} style={{ maxWidth: '800px' }}>
          <div className="request-detail-header">
            <h2 className="admin-card-title">
              <FiEdit /> Edit Paper
            </h2>
            <button
              onClick={() => setShowEditModal(false)}
              style={{ color: 'var(--royal-velvet)' }}
            >
              <FiXCircle size={24} />
            </button>
          </div>

          <div className="request-detail-content">
            <div className="admin-form-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
              <div style={{ gridColumn: '1 / -1' }}>
                <label className="admin-form-label">Title *</label>
                <input
                  type="text"
                  value={editForm.title}
                  onChange={(e) => setEditForm({...editForm, title: e.target.value})}
                  className="admin-form-input"
                  placeholder="Enter paper title"
                />
              </div>

              <div style={{ gridColumn: '1 / -1' }}>
                <label className="admin-form-label">Description</label>
                <textarea
                  value={editForm.description}
                  onChange={(e) => setEditForm({...editForm, description: e.target.value})}
                  rows="3"
                  className="admin-form-input"
                  placeholder="Enter paper description"
                />
              </div>

              <div>
                <label className="admin-form-label">Journal</label>
                <input
                  type="text"
                  value={editForm.journal}
                  onChange={(e) => setEditForm({...editForm, journal: e.target.value})}
                  className="admin-form-input"
                  placeholder="Journal name"
                />
              </div>
              <div>
                <label className="admin-form-label">Year</label>
                <input
                  type="number"
                  value={editForm.year}
                  onChange={(e) => setEditForm({...editForm, year: e.target.value})}
                  className="admin-form-input"
                  placeholder="Publication year"
                  min="1900"
                  max={new Date().getFullYear()}
                />
              </div>

              <div>
                <label className="admin-form-label">Publisher</label>
                <input
                  type="text"
                  value={editForm.publisher}
                  onChange={(e) => setEditForm({...editForm, publisher: e.target.value})}
                  className="admin-form-input"
                  placeholder="Publisher name"
                />
              </div>

              <div>
                <label className="admin-form-label">DOI</label>
                <input
                  type="text"
                  value={editForm.doi}
                  onChange={(e) => setEditForm({...editForm, doi: e.target.value})}
                  className="admin-form-input"
                  placeholder="Digital Object Identifier"
                />
              </div>

              <div style={{ gridColumn: '1 / -1' }}>
                <label className="admin-form-label">Authors (comma separated)</label>
                <textarea
                  value={Array.isArray(editForm.authors) 
                    ? editForm.authors.map(author => 
                        typeof author === 'object' 
                          ? (author.name || `${author.firstName || ''} ${author.lastName || ''}`.trim() || 'Unknown Author')
                          : String(author)
                      ).join(', ')
                    : String(editForm.authors || '')
                  }
                  onChange={(e) => {
                    const authorsText = e.target.value;
                    const authorsArray = authorsText.split(',').map(author => author.trim()).filter(author => author);
                    setEditForm({...editForm, authors: authorsArray});
                  }}
                  rows="2"
                  className="admin-form-input"
                  placeholder="Enter authors separated by commas"
                />
              </div>

              <div>
                <label className="admin-form-label">Tags/Keywords (comma separated)</label>
                <textarea
                  value={Array.isArray(editForm.tags) 
                    ? editForm.tags.map(tag => 
                        typeof tag === 'object' 
                          ? (tag.name || tag.id || String(tag))
                          : String(tag)
                      ).join(', ')
                    : String(editForm.tags || '')
                  }
                  onChange={(e) => {
                    const tagsText = e.target.value;
                    const tagsArray = tagsText.split(',').map(tag => tag.trim()).filter(tag => tag);
                    setEditForm({...editForm, tags: tagsArray});
                  }}
                  rows="2"
                  className="admin-form-input"
                  placeholder="Enter tags/keywords separated by commas"
                />
              </div>

              <div>
                <label className="admin-form-label">SDGs (comma separated)</label>
                <textarea
                  value={Array.isArray(editForm.sdgs) 
                    ? editForm.sdgs.map(sdg => 
                        typeof sdg === 'object' 
                          ? (sdg.name || sdg.id || String(sdg))
                          : String(sdg)
                      ).join(', ')
                    : String(editForm.sdgs || '')
                  }
                  onChange={(e) => {
                    const sdgsText = e.target.value;
                    const sdgsArray = sdgsText.split(',').map(sdg => sdg.trim()).filter(sdg => sdg);
                    setEditForm({...editForm, sdgs: sdgsArray});
                  }}
                  rows="2"
                  className="admin-form-input"
                  placeholder="Enter SDGs separated by commas"
                />
              </div>

              <div style={{ gridColumn: '1 / -1' }}>
                <label className="admin-form-label">References</label>
                <textarea
                  value={editForm.references}
                  onChange={(e) => setEditForm({...editForm, references: e.target.value})}
                  rows="3"
                  className="admin-form-input"
                  placeholder="Enter references/bibliography"
                />
              </div>

              <div style={{ gridColumn: '1 / -1', display: 'flex', gap: '30px', marginTop: '10px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={editForm.isPublished}
                    onChange={(e) => setEditForm({...editForm, isPublished: e.target.checked})}
                    style={{ width: '18px', height: '18px', accentColor: 'var(--royal-velvet)' }}
                  />
                  <span style={{ fontWeight: '500', color: 'var(--text-dark)' }}>Published</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={editForm.conferenceProceeding}
                    onChange={(e) => setEditForm({...editForm, conferenceProceeding: e.target.checked})}
                    style={{ width: '18px', height: '18px', accentColor: 'var(--royal-velvet)' }}
                  />
                  <span style={{ fontWeight: '500', color: 'var(--text-dark)' }}>Conference Proceeding</span>
                </label>
              </div>
            </div>
            
            <div className="request-actions" style={{ marginTop: '30px' }}>
              <button
                onClick={() => setShowEditModal(false)}
                className="admin-btn admin-btn-secondary"
                disabled={editLoading}
              >
                Cancel
              </button>
              <button
                onClick={handleSaveEdit}
                className="admin-btn admin-btn-primary"
                disabled={editLoading || !editForm.title.trim()}
              >
                {editLoading ? (
                  <>
                    <div className="admin-loading-spinner" style={{ width: '16px', height: '16px', borderWidth: '2px' }}></div>
                    Saving...
                  </>
                ) : (
                  <>
                    <FiCheck /> Save Changes
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // Delete Confirmation Modal
  const renderDeleteModal = () => {
    if (!showDeleteModal || !paperToDelete) return null;

    return (
      <div className="request-detail-overlay" onClick={() => setShowDeleteModal(false)}>
        <div className="request-detail-modal" style={{ maxWidth: '500px' }} onClick={e => e.stopPropagation()}>
          <div className="request-detail-header" style={{ background: 'linear-gradient(to right, #fff, #fff5f5)' }}>
            <h2 className="admin-card-title" style={{ color: 'var(--error-red)' }}>
              <FiTrash2 /> Delete Paper
            </h2>
            <button
              onClick={() => setShowDeleteModal(false)}
              style={{ color: 'var(--error-red)' }}
            >
              <FiXCircle size={24} />
            </button>
          </div>

          <div className="request-detail-content" style={{ textAlign: 'center' }}>
            <div style={{ 
              width: '64px', 
              height: '64px', 
              backgroundColor: '#fff5f5', 
              borderRadius: '50%', 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'center', 
              color: 'var(--error-red)', 
              fontSize: '28px', 
              margin: '0 auto 20px' 
            }}>
              <FiTrash2 />
            </div>
            <p style={{ fontSize: '18px', fontWeight: '600', color: 'var(--text-dark)', marginBottom: '12px' }}>
              Are you sure you want to delete this paper?
            </p>
            <p style={{ color: 'var(--royal-velvet)', fontWeight: '500', marginBottom: '20px' }}>
              "{paperToDelete.title}"
            </p>
            <p style={{ fontSize: '14px', color: 'var(--error-red)', backgroundColor: '#fff5f5', padding: '10px', borderRadius: '6px' }}>
              <FiAlertCircle style={{ verticalAlign: 'middle', marginRight: '6px' }} />
              This action cannot be undone. The file and all data will be permanently removed.
            </p>
            
            <div className="request-actions" style={{ justifyContent: 'center', marginTop: '30px' }}>
              <button
                onClick={() => setShowDeleteModal(false)}
                className="admin-btn admin-btn-secondary"
              >
                Cancel
              </button>
              <button
                onClick={confirmDelete}
                className="admin-btn admin-btn-danger"
              >
                <FiTrash2 /> Delete Paper
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // Styles object using the royal velvet theme
  const styles = {
    // Layout styles
    loadingContainer: {
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'center',
      alignItems: 'center',
      minHeight: '60vh',
      color: 'var(--royal-velvet)'
    },
    loadingSpinner: {
      width: '50px',
      height: '50px',
      border: '4px solid var(--medium-gray)',
      borderTop: '4px solid var(--royal-velvet)',
      borderRadius: '50%',
      animation: 'spin 1s linear infinite',
      marginBottom: '20px'
    },
    loadingText: {
      fontSize: '18px',
      fontWeight: '500'
    },
    spinning: {
      animation: 'spin 1s linear infinite'
    },

    // Header styles
    header: {
      marginBottom: '32px'
    },
    headerTop: {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: '24px'
    },
    title: {
      fontSize: '32px',
      fontWeight: 'bold',
      color: 'var(--text-dark)',
      display: 'flex',
      alignItems: 'center',
      gap: '12px',
      margin: 0
    },
    titleIcon: {
      color: 'var(--royal-velvet)'
    },
    headerActions: {
      display: 'flex',
      gap: '12px'
    },
    refreshButton: {
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
      padding: '10px 16px',
      backgroundColor: 'var(--royal-velvet)',
      color: 'white',
      border: 'none',
      borderRadius: '8px',
      cursor: 'pointer',
      fontSize: '14px',
      fontWeight: '500',
      transition: 'all 0.3s ease',
      boxShadow: '0 2px 8px rgba(128, 0, 0, 0.1)'
    },

    // Statistics styles
    statsGrid: {
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
      gap: '20px',
      marginBottom: '32px'
    },
    statCard: {
      display: 'flex',
      alignItems: 'center',
      padding: '24px',
      backgroundColor: 'white',
      borderRadius: '12px',
      boxShadow: '0 4px 12px rgba(128, 0, 0, 0.1)',
      border: '1px solid var(--medium-gray)',
      transition: 'transform 0.2s ease, box-shadow 0.2s ease'
    },
    statIcon: {
      width: '48px',
      height: '48px',
      backgroundColor: 'var(--royal-velvet-bg)',
      borderRadius: '12px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      color: 'var(--royal-velvet)',
      fontSize: '20px',
      marginRight: '16px'
    },
    statContent: {
      flex: 1
    },
    statTitle: {
      fontSize: '14px',
      fontWeight: '500',
      color: '#6c757d',
      margin: '0 0 4px 0'
    },
    statValue: {
      fontSize: '24px',
      fontWeight: 'bold',
      color: 'var(--text-dark)',
      margin: 0
    },

    // Controls styles
    controlsContainer: {
      display: 'flex',
      gap: '16px',
      marginBottom: '24px',
      flexWrap: 'wrap'
    },
    searchContainer: {
      position: 'relative',
      flex: '1',
      minWidth: '300px'
    },
    searchIcon: {
      position: 'absolute',
      left: '12px',
      top: '50%',
      transform: 'translateY(-50%)',
      color: '#6c757d',
      fontSize: '18px'
    },
    searchInput: {
      width: '100%',
      padding: '12px 12px 12px 40px',
      fontSize: '16px',
      border: '2px solid var(--medium-gray)',
      borderRadius: '8px',
      backgroundColor: 'white',
      transition: 'border-color 0.3s ease',
      outline: 'none'
    },
    filterContainer: {
      display: 'flex',
      gap: '12px'
    },
    filterSelect: {
      padding: '12px 16px',
      fontSize: '14px',
      border: '2px solid var(--medium-gray)',
      borderRadius: '8px',
      backgroundColor: 'white',
      color: 'var(--text-dark)',
      cursor: 'pointer',
      outline: 'none',
      transition: 'border-color 0.3s ease'
    },

    // Message styles
    messageContainer: {
      display: 'flex',
      alignItems: 'center',
      gap: '12px',
      padding: '16px 20px',
      borderRadius: '8px',
      marginBottom: '24px',
      fontSize: '16px',
      fontWeight: '500'
    },
    messageIcon: {
      fontSize: '18px'
    },
    messageSuccess: {
      backgroundColor: '#d4edda',
      color: '#155724',
      border: '1px solid #c3e6cb'
    },
    messageError: {
      backgroundColor: '#f8d7da',
      color: '#721c24',
      border: '1px solid #f5c6cb'
    },
    messageInfo: {
      backgroundColor: '#d1ecf1',
      color: '#0c5460',
      border: '1px solid #bee5eb'
    },

    // Papers container styles
    papersContainer: {
      minHeight: '400px'
    },
    papersGrid: {
      display: 'grid',
      gap: '24px'
    },
    paperCard: {
      backgroundColor: 'white',
      borderRadius: '12px',
      padding: '24px',
      boxShadow: '0 4px 12px rgba(128, 0, 0, 0.1)',
      border: '1px solid var(--medium-gray)',
      transition: 'transform 0.2s ease, box-shadow 0.2s ease'
    },
    paperHeader: {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      marginBottom: '16px'
    },
    paperTitle: {
      fontSize: '20px',
      fontWeight: 'bold',
      color: 'var(--text-dark)',
      margin: 0,
      flex: 1,
      lineHeight: '1.4'
    },
    paperActions: {
      display: 'flex',
      gap: '8px',
      marginLeft: '16px'
    },
    actionButton: {
      width: '40px',
      height: '40px',
      border: 'none',
      borderRadius: '8px',
      cursor: 'pointer',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontSize: '16px',
      transition: 'all 0.2s ease',
      backgroundColor: '#f8f9fa',
      color: '#6c757d'
    },
    deleteButton: {
      backgroundColor: '#fff5f5',
      color: '#dc3545'
    },
    paperDescription: {
      fontSize: '16px',
      color: '#6c757d',
      lineHeight: '1.5',
      margin: '0 0 20px 0'
    },
    paperMeta: {
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))',
      gap: '12px',
      marginBottom: '16px'
    },
    metaRow: {
      display: 'flex',
      alignItems: 'center',
      fontSize: '14px'
    },
    metaLabel: {
      display: 'flex',
      alignItems: 'center',
      gap: '6px',
      fontWeight: '500',
      color: '#495057',
      minWidth: '80px'
    },
    metaValue: {
      color: '#6c757d',
      marginLeft: '8px'
    },
    tagsContainer: {
      display: 'flex',
      flexWrap: 'wrap',
      gap: '8px',
      marginBottom: '16px'
    },
    tag: {
      display: 'inline-flex',
      alignItems: 'center',
      gap: '4px',
      padding: '4px 8px',
      backgroundColor: 'var(--royal-velvet-bg)',
      color: 'var(--royal-velvet)',
      fontSize: '12px',
      fontWeight: '500',
      borderRadius: '6px',
      border: '1px solid rgba(128, 0, 0, 0.2)'
    },
    paperStats: {
      display: 'flex',
      gap: '20px',
      fontSize: '14px',
      color: '#6c757d'
    },
    statItem: {
      display: 'flex',
      alignItems: 'center',
      gap: '6px'
    },

    // Empty state styles
    emptyState: {
      textAlign: 'center',
      padding: '60px 20px',
      color: '#6c757d'
    },
    emptyIcon: {
      fontSize: '64px',
      color: '#e9ecef',
      marginBottom: '20px'
    },
    emptyTitle: {
      fontSize: '24px',
      fontWeight: 'bold',
      color: '#495057',
      margin: '0 0 12px 0'
    },
    emptyDescription: {
      fontSize: '16px',
      lineHeight: '1.5',
      maxWidth: '400px',
      margin: '0 auto'
    },

    // Modal styles
    modalOverlay: {
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.6)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 1000,
      padding: '20px'
    },
    modalContent: {
      backgroundColor: 'white',
      borderRadius: '12px',
      width: '100%',
      maxWidth: '600px',
      maxHeight: '90vh',
      overflowY: 'auto',
      boxShadow: '0 20px 60px rgba(0, 0, 0, 0.3)'
    },
    modalHeader: {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      padding: '24px 24px 0 24px',
      borderBottom: '1px solid #e9ecef',
      marginBottom: '24px'
    },
    modalTitle: {
      fontSize: '24px',
      fontWeight: 'bold',
      color: 'var(--text-dark)',
      display: 'flex',
      alignItems: 'center',
      gap: '12px',
      margin: 0
    },
    modalCloseButton: {
      width: '40px',
      height: '40px',
      border: 'none',
      borderRadius: '8px',
      backgroundColor: '#f8f9fa',
      color: '#6c757d',
      cursor: 'pointer',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontSize: '18px',
      transition: 'all 0.2s ease'
    },
    modalBody: {
      padding: '0 24px'
    },
    modalFooter: {
      display: 'flex',
      justifyContent: 'flex-end',
      gap: '12px',
      padding: '24px',
      borderTop: '1px solid var(--medium-gray)',
      marginTop: '24px'
    },

    // Form styles
    formGrid: {
      display: 'grid',
      gap: '20px'
    },
    formRow: {
      display: 'grid',
      gridTemplateColumns: '1fr 1fr',
      gap: '16px'
    },
    formGroup: {
      display: 'flex',
      flexDirection: 'column'
    },
    formLabel: {
      fontSize: '14px',
      fontWeight: '600',
      color: '#495057',
      marginBottom: '6px'
    },
    formInput: {
      padding: '12px',
      fontSize: '16px',
      border: '2px solid var(--medium-gray)',
      borderRadius: '8px',
      backgroundColor: 'white',
      transition: 'border-color 0.3s ease',
      outline: 'none'
    },
    formTextarea: {
      padding: '12px',
      fontSize: '16px',
      border: '2px solid var(--medium-gray)',
      borderRadius: '8px',
      backgroundColor: 'white',
      transition: 'border-color 0.3s ease',
      outline: 'none',
      resize: 'vertical',
      minHeight: '80px'
    },
    checkboxLabel: {
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
      fontSize: '16px',
      color: '#333',
      cursor: 'pointer',
      userSelect: 'none'
    },
    checkbox: {
      width: '18px',
      height: '18px',
      accentColor: 'var(--royal-velvet)',
      cursor: 'pointer'
    },

    // Button styles
    saveButton: {
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
      padding: '12px 24px',
      backgroundColor: 'var(--royal-velvet)',
      color: 'white',
      border: 'none',
      borderRadius: '8px',
      cursor: 'pointer',
      fontSize: '16px',
      fontWeight: '500',
      transition: 'all 0.3s ease'
    },
    cancelButton: {
      padding: '12px 24px',
      backgroundColor: '#f8f9fa',
      color: '#6c757d',
      border: '2px solid var(--medium-gray)',
      borderRadius: '8px',
      cursor: 'pointer',
      fontSize: '16px',
      fontWeight: '500',
      transition: 'all 0.3s ease'
    },
    dangerButton: {
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
      padding: '12px 24px',
      backgroundColor: '#dc3545',
      color: 'white',
      border: 'none',
      borderRadius: '8px',
      cursor: 'pointer',
      fontSize: '16px',
      fontWeight: '500',
      transition: 'all 0.3s ease'
    },
    buttonSpinner: {
      width: '16px',
      height: '16px',
      border: '2px solid transparent',
      borderTop: '2px solid currentColor',
      borderRadius: '50%',
      animation: 'spin 1s linear infinite'
    },

    // Confirmation modal styles
    confirmModalContent: {
      backgroundColor: 'white',
      borderRadius: '12px',
      width: '100%',
      maxWidth: '480px',
      boxShadow: '0 20px 60px rgba(0, 0, 0, 0.3)'
    },
    confirmModalHeader: {
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      padding: '32px 24px 16px 24px',
      textAlign: 'center'
    },
    dangerIcon: {
      width: '64px',
      height: '64px',
      backgroundColor: '#fff5f5',
      borderRadius: '50%',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      color: '#dc3545',
      fontSize: '24px',
      marginBottom: '16px'
    },
    confirmTitle: {
      fontSize: '24px',
      fontWeight: 'bold',
      color: 'var(--text-dark)',
      margin: 0
    },
    confirmModalBody: {
      padding: '0 24px 16px 24px',
      textAlign: 'center'
    },
    confirmMessage: {
      fontSize: '16px',
      color: '#495057',
      margin: '0 0 12px 0',
      lineHeight: '1.5'
    },
    confirmWarning: {
      fontSize: '14px',
      color: '#dc3545',
      margin: 0,
      fontWeight: '500'
    },
    confirmModalFooter: {
      display: 'flex',
      justifyContent: 'center',
      gap: '12px',
      padding: '24px',
      borderTop: '1px solid var(--medium-gray)'
    }
  };

  // Main component return
  return (
    <AdminLayout>
      <div>
        <style>
          {`
            @keyframes spin {
              0% { transform: rotate(0deg); }
              100% { transform: rotate(360deg); }
            }
            
            /* Hover effects */
            .admin-manage-papers button:hover {
              transform: translateY(-1px);
              box-shadow: 0 4px 12px rgba(128, 0, 0, 0.1);
            }
            
            .admin-manage-papers input:focus,
            .admin-manage-papers textarea:focus,
            .admin-manage-papers select:focus {
              border-color: var(--royal-velvet) !important;
              box-shadow: 0 0 0 3px rgba(128, 0, 0, 0.1) !important;
            }
            
            .admin-manage-papers .paper-card:hover {
              transform: translateY(-2px);
              box-shadow: 0 8px 24px rgba(128, 0, 0, 0.1) !important;
            }
            
            .admin-manage-papers .action-button:hover {
              background-color: var(--royal-velvet) !important;
              color: white !important;
            }
            
            .admin-manage-papers .delete-button:hover {
              background-color: #dc3545 !important;
              color: white !important;
            }
          `}
        </style>
        <div className="admin-manage-papers">
          {renderContent()}
          {renderEditModal()}
          {renderDeleteModal()}
        </div>
      </div>
    </AdminLayout>
  );
};

export default AdminManagePapers;
