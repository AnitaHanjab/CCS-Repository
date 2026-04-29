import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { paperService, userService } from '../services/service';
import { getSDGDescription } from '../utils/sdgUtils';
import { notifyWarning, notifyError } from '../utils/notificationUtils';
import '../styles/ManagePapers.css';

const ManagePapers = () => {
  const navigate = useNavigate();
  const [papers, setPapers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedPaper, setSelectedPaper] = useState(null);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [selectedPapersForDownload, setSelectedPapersForDownload] = useState([]); // For bulk download
  const [downloading, setDownloading] = useState(false); // For download progress
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [title, setTitle] = useState('');
  const [abstract, setAbstract] = useState(''); // Changed from description to abstract
  const [journal, setJournal] = useState('');
  const [year, setYear] = useState(new Date().getFullYear().toString());
  const [publisher, setPublisher] = useState('');
  const [authorsList, setAuthorsList] = useState([]);
  const [keywordsList, setKeywordsList] = useState([]);
  const [selectedSDGs, setSelectedSDGs] = useState([]);
  const [currentAuthor, setCurrentAuthor] = useState('');
  const [currentAuthorEmail, setCurrentAuthorEmail] = useState(''); // New for author email
  const [currentAuthorPhone, setCurrentAuthorPhone] = useState(''); // New for author phone
  const [currentKeyword, setCurrentKeyword] = useState('');
  const [doi, setDoi] = useState('');
  const [message, setMessage] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [isPublished, setIsPublished] = useState(false); // New for published status
  const [references, setReferences] = useState(''); // New for references
  const [conferenceProceeding, setConferenceProceeding] = useState(false); // New for conference proceeding status
  const [hasPublisher, setHasPublisher] = useState(false); // Radio button state for publisher
  const [hasDoi, setHasDoi] = useState(false); // Radio button state for DOI
  const [hasConference, setHasConference] = useState(false); // Radio button state for conference
  const [allUsers, setAllUsers] = useState([]); // For storing users from the database
  const [selectedUserId, setSelectedUserId] = useState(''); // For selected user as author
  const [authorSearchTerm, setAuthorSearchTerm] = useState(''); // New state for author search
  const [paperQueue, setPaperQueue] = useState([]);
  const [category, setCategory] = useState('');
  const [editingQueueIndex, setEditingQueueIndex] = useState(null);
  
  // SDG options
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
    { id: 10, name: "Reduced Inequalities" },
    { id: 11, name: "Sustainable Cities and Communities" },
    { id: 12, name: "Responsible Consumption and Production" },
    { id: 13, name: "Climate Action" },
    { id: 14, name: "Life Below Water" },
    { id: 15, name: "Life on Land" },
    { id: 16, name: "Peace, Justice and Strong Institutions" },
    { id: 17, name: "Partnerships for the Goals" }
  ];

  // Helper function to get user ID regardless of property name (id or _id)
  const getUserId = () => {
    const user = localStorage.getItem('user');
    if (user) {
      try {
        const userData = JSON.parse(user);
        return userData.id || userData._id; // Return id or _id, whichever exists
      } catch (error) {
        console.error('Error parsing user data from localStorage:', error);
        return null;
      }
    }
    return null;
  };

  // Helper function to format user name properly
  const formatUserName = (user) => {
    if (!user) return 'Unknown User';
    
    // Debug logging
    console.log('formatUserName called with:', user);
    
    const firstName = (user.firstName || '').trim();
    const lastName = (user.lastName || '').trim();
    
    if (firstName && lastName) {
      return `${lastName}, ${firstName}`;
    } else if (firstName) {
      return firstName;
    } else if (lastName) {
      return lastName;
    } else if (user.email) {
      // Use email as fallback if no name is available
      return user.email.split('@')[0];
    } else {
      return 'Unknown User';
    }
  };
  const userId = getUserId();

  // Check if user is authenticated
  useEffect(() => {
    if (!userId) {
      setMessage('Please log in to access your papers.');
      navigate('/signin');
      return;
    }
  }, [userId, navigate]);

  useEffect(() => {
    if (userId) {
      loadPapers();
    }
  }, [userId]);

  // Fetch all users for author selection
  useEffect(() => {
    if (userId) {
      fetchUsers();
    }
  }, [userId]);

  // Check for user data completeness on component mount
  useEffect(() => {
    refreshUserDataIfNeeded();
  }, []);

  // Updated fetchUsers function to handle both _id and id fields
  const fetchUsers = async () => {
    try {
      // Use the co-author specific endpoint that doesn't require admin privileges
      const users = await userService.getAllUsersForCoAuthors();
      
      // Process users to ensure consistent ID field
      const processedUsers = users.map(user => ({
        ...user,
        _id: user._id || user.id, // Ensure _id is available
        id: user.id || user._id    // Ensure id is available
      }));
      
      setAllUsers(processedUsers);
    } catch (error) {
      console.error('Error fetching users:', error);
      console.error('Full error details:', JSON.stringify(error, null, 2));
      // Show the error message to help debug
      setMessage(`Error fetching users: ${error.message || JSON.stringify(error)}`);
    }
  };

  const loadPapers = async () => {
    if (!userId) {
      return;
    }
    
    setLoading(true);
    try {
      const userPapers = await paperService.getUserPapers(userId);
      setPapers(userPapers);
    } catch (error) {
      setMessage('Error loading papers: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleFileSelect = (files) => {
    if (files && files.length > 0) {
      const allowedTypes = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/msword'];
      const maxSize = 500 * 1024 * 1024; // 500MB limit

      if (files.length > 1) {
        const msg = 'Only one file can be uploaded at a time. Using the first selected file.';
        setMessage(msg);
        notifyWarning(msg);
      }

      const file = files[0];

      if (!allowedTypes.includes(file.type)) {
        const msg = `File ${file.name} is not allowed. Only PDF, DOCX, and DOC files are supported.`;
        setMessage(msg);
        notifyWarning(msg);
        resetFileInput();
        return;
      }

      if (file.size > maxSize) {
        const msg = `File ${file.name} exceeds 500MB limit. File size: ${(file.size / (1024 * 1024)).toFixed(2)}MB`;
        setMessage(msg);
        notifyWarning(msg);
        resetFileInput();
        return;
      }

      setSelectedFiles([file]);
      if (!title) {
        setTitle(file.name.replace(/\.[^/.]+$/, ""));
      }
      setMessage('');
      resetFileInput();
    }
  };

  const handleFileInputChange = (event) => {
    const files = event.target.files;
    handleFileSelect(files);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setDragOver(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setDragOver(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const files = e.dataTransfer.files;
    handleFileSelect(files);
  };

  const removeSelectedFile = (index) => {
    const updatedFiles = selectedFiles.filter((_, i) => i !== index);
    setSelectedFiles(updatedFiles);
    // Reset file input
    const fileInput = document.getElementById('fileInput');
    if (fileInput) {
      fileInput.value = '';
    }
  };

  const resetFileInput = () => {
    const fileInput = document.getElementById('fileInput');
    if (fileInput) {
      fileInput.value = '';
    }
  };

  const addAuthor = () => {
    if (selectedUserId) {
      // Find the selected user from allUsers
      const selectedUser = allUsers.find(user => (user._id === selectedUserId || user.id === selectedUserId));
      
      if (!selectedUser) {
        setMessage('Selected user not found');
        return;
      }
      
      // Create author object with user details
      const authorDetails = {
        userId: selectedUser._id || selectedUser.id,
        name: formatUserName(selectedUser),
        email: selectedUser.email,
        phone: selectedUser.phoneNumber || ''
      };
      
      // Check if this user is already added as an author
      const authorExists = authorsList.some(author => 
        author.userId === authorDetails.userId
      );
      
      if (!authorExists) {
        setAuthorsList([...authorsList, authorDetails]);
        setSelectedUserId(''); // Reset selection
        setAuthorSearchTerm(''); // Also clear the search term after adding
        setMessage('');
      } else {
        setMessage('This user is already added as an author');
      }
    } else {
      setMessage('Please select a user to add as an author');
    }
  };

  const removeAuthor = (index) => {
    setAuthorsList(authorsList.filter((_, i) => i !== index));
  };

  // Filter users based on search term
  const filteredUsers = allUsers.filter(user => {
    if (!authorSearchTerm) return true; // Show all when no search term
    
    const formattedName = formatUserName(user).toLowerCase();
    const firstName = (user.firstName || '').toLowerCase();
    const lastName = (user.lastName || '').toLowerCase();
    const email = (user.email || '').toLowerCase();
    const department = (user.department || '').toLowerCase();
    const searchLower = authorSearchTerm.toLowerCase();
    
    // Search by formatted name, individual name fields, email, or department
    return formattedName.includes(searchLower) || 
           firstName.includes(searchLower) ||
           lastName.includes(searchLower) ||
           email.includes(searchLower) || 
           department.includes(searchLower);
  });

  const addKeyword = () => {
    if (currentKeyword.trim() && !keywordsList.includes(currentKeyword.trim())) {
      setKeywordsList([...keywordsList, currentKeyword.trim()]);
      setCurrentKeyword('');
    }
  };

  const removeKeyword = (index) => {
    setKeywordsList(keywordsList.filter((_, i) => i !== index));
  };

  const handleSDGChange = (sdgId) => {
    setSelectedSDGs(prev => 
      prev.includes(sdgId) 
        ? prev.filter(id => id !== sdgId)
        : [...prev, sdgId]
    );
  };

  const openUploadModal = () => {
    resetForm(); // Call resetForm to initialize the authors list with current user
    setShowUploadModal(true);
    setAuthorSearchTerm('');
  };

  const closeUploadModal = () => {
    setShowUploadModal(false);
    resetForm();
    setAuthorSearchTerm('');
  };

  const openEditModal = (paper) => {
    setSelectedPaper(paper);
    setShowEditModal(true);
    setTitle(paper.title || '');
    setAbstract(paper.abstract || paper.description || ''); // Support both abstract and description
    setJournal(paper.journal || '');
    setYear(paper.year || new Date().getFullYear().toString());
    setPublisher(paper.publisher || '');
    setDoi(paper.doi || '');
    setReferences(paper.references || '');
    setAuthorsList(paper.authors || []);
    setKeywordsList(paper.tags || paper.keywords || []); // Support both tags and keywords
    
    // Fixed: Handle different SDG formats properly
    let sdgs = [];
    if (paper.sdgs) {
      if (Array.isArray(paper.sdgs)) {
        // Handle array of objects with id property
        if (paper.sdgs.length > 0 && typeof paper.sdgs[0] === 'object') {
          sdgs = paper.sdgs.map(sdg => sdg.id || sdg);
        } 
        // Handle array of numbers or strings
        else {
          sdgs = paper.sdgs.map(sdg => {
            if (typeof sdg === 'string') {
              const match = sdg.match(/^(\d+):/);
              return match ? parseInt(match[1], 10) : (parseInt(sdg, 10) || sdg);
            }
            return sdg;
          });
        }
      }
    }
    setSelectedSDGs(sdgs);
    
    setIsPublished(paper.isPublished || false);
    setConferenceProceeding(paper.conferenceProceeding || false);
    setHasPublisher(!!paper.publisher);
    setHasDoi(!!paper.doi);
    setHasConference(paper.conferenceProceeding || false);
    setAuthorSearchTerm('');
    
    // Show a message indicating edit mode and role
    if (paper.isOwner) {
      setMessage('You are editing this paper as the main author.');
    } else if (paper.isCoAuthor) {
      setMessage('You are editing this paper as a co-author.');
    }
  };

  const closeEditModal = () => {
    setShowEditModal(false);
    setSelectedPaper(null);
    resetForm();
    setAuthorSearchTerm('');
  };

  // Modified resetForm to handle the current user as the first author
  const resetForm = () => {
    // Get current user details
    const currentUser = getUserFromLocalStorage();
    const currentUserId = getUserId();
    
    // Initialize authors list with current user if available
    const initialAuthorsList = currentUser ? [{
      userId: currentUserId,
      name: formatUserName(currentUser),
      email: currentUser.email,
      phone: currentUser.phoneNumber || ''
    }] : [];
    
    setSelectedFiles([]); // Changed from setSelectedFile to setSelectedFiles
    setTitle('');
    setAbstract('');
    setJournal('');
    setPublisher('');
    setYear(new Date().getFullYear().toString());
    setAuthorsList(initialAuthorsList);
    setKeywordsList([]);
    setSelectedSDGs([]);
    setCurrentAuthor('');
    setCurrentKeyword('');
    setDoi('');
    setSelectedPaper(null);
    setIsPublished(false);
    setReferences('');
    setConferenceProceeding(false);
    setHasPublisher(false);
    setHasDoi(false);
    setHasConference(false);
    setSelectedUserId('');
    setCategory('');
    setEditingQueueIndex(null);
  };

  // Helper function to get user details from localStorage
  const getUserFromLocalStorage = () => {
    const user = localStorage.getItem('user');
    if (user) {
      try {
        const userData = JSON.parse(user);
        // Ensure userData has consistent id field
        userData.id = userData.id || userData._id;
        userData._id = userData._id || userData.id;
        return userData;
      } catch (error) {
        console.error('Error parsing user data from localStorage:', error);
        return null;
      }
    }
    return null;
  };

  // Helper function to refresh user data if firstName/lastName are missing
  const refreshUserDataIfNeeded = async () => {
    const currentUser = getUserFromLocalStorage();
    if (currentUser && (!currentUser.firstName || !currentUser.lastName)) {
      try {
        // The user needs to log in again to get updated data
        setMessage('Please log out and log in again to update your profile information.');
      } catch (error) {
        console.error('Error refreshing user data:', error);
      }
    }
  };

  
  const handleAddAnother = () => {
    // Validation
    if (!title.trim() || !abstract.trim() || !category || keywordsList.length === 0 || selectedFiles.length === 0) {
      const msg = 'Please complete and upload the current research paper before adding another.';
      setMessage(msg);
      notifyError(msg);
      return;
    }
    
    // Create paper object
    const newPaper = {
      title,
      abstract,
      category,
      keywords: [...keywordsList],
      sdgs: [...selectedSDGs],
      authors: [...authorsList],
      files: [...selectedFiles],
      isPublished,
      journal,
      year,
      publisher,
      doi,
      references,
      hasPublisher,
      hasDoi,
      hasConference,
      conferenceProceeding
    };

    if (editingQueueIndex !== null) {
      // Update existing
      const newQueue = [...paperQueue];
      newQueue[editingQueueIndex] = newPaper;
      setPaperQueue(newQueue);
    } else {
      // Add to queue
      setPaperQueue([...paperQueue, newPaper]);
    }
    
    resetForm();
  };

  const handleEditQueueItem = (index) => {
    const p = paperQueue[index];
    setTitle(p.title);
    setAbstract(p.abstract);
    setCategory(p.category);
    setKeywordsList([...p.keywords]);
    setSelectedSDGs([...p.sdgs]);
    setAuthorsList([...p.authors]);
    setSelectedFiles([...p.files]);
    setIsPublished(p.isPublished);
    setJournal(p.journal);
    setYear(p.year);
    setPublisher(p.publisher);
    setDoi(p.doi);
    setReferences(p.references);
    setHasPublisher(p.hasPublisher);
    setHasDoi(p.hasDoi);
    setHasConference(p.hasConference);
    setConferenceProceeding(p.conferenceProceeding);
    setEditingQueueIndex(index);
  };

  const handleDeleteQueueItem = (index) => {
    const newQueue = paperQueue.filter((_, i) => i !== index);
    setPaperQueue(newQueue);
    if (editingQueueIndex === index) {
      resetForm();
    } else if (editingQueueIndex > index) {
      setEditingQueueIndex(editingQueueIndex - 1);
    }
  };

  const handleSubmitAll = async (event) => {
    if (event) event.preventDefault();
    
    let finalQueue = [...paperQueue];
    
    // If the current form has enough data, automatically add it
    if (title.trim() && abstract.trim() && category && keywordsList.length > 0 && selectedFiles.length > 0) {
      const currentPaper = {
        title, abstract, category, keywords: [...keywordsList], sdgs: [...selectedSDGs], authors: [...authorsList],
        files: [...selectedFiles], isPublished, journal, year, publisher, doi, references,
        hasPublisher, hasDoi, hasConference, conferenceProceeding
      };
      if (editingQueueIndex !== null) {
        finalQueue[editingQueueIndex] = currentPaper;
      } else {
        finalQueue.push(currentPaper);
      }
    } else if (finalQueue.length === 0) {
      const msg = 'Please complete the form before submitting.';
      setMessage(msg);
      notifyError(msg);
      return;
    }
    
    setUploading(true);
    try {
      let totalFiles = 0;
      for (const paper of finalQueue) {
        const additionalData = {
          journal: paper.isPublished ? paper.journal : '',
          isPublished: paper.isPublished,
          year: paper.year,
          publisher: paper.isPublished && paper.hasPublisher ? paper.publisher : '',
          authors: paper.authors,
          tags: paper.keywords,
          sdgs: paper.sdgs.map(sdg => typeof sdg === 'object' ? sdg : { id: sdg }),
          doi: paper.isPublished && paper.hasDoi ? paper.doi : '',
          references: paper.references,
          conferenceProceeding: paper.isPublished && paper.hasConference,
          category: paper.category
        };
        
        await paperService.uploadMultiple(paper.files, userId, paper.title, paper.abstract, additionalData);
        totalFiles += paper.files.length;
      }
      setMessage(`${finalQueue.length} paper(s) uploaded successfully!`);
      setPaperQueue([]);
      closeUploadModal();
      loadPapers(); // Refresh the list
    } catch (error) {
      setMessage('Upload failed: ' + error.message);
    } finally {
      setUploading(false);
    }
  };

  const handleUpload = async (event) => {
    event.preventDefault();
    
    if (!selectedFiles || selectedFiles.length === 0) {
      const msg = 'Please select at least one file';
      setMessage(msg);
      notifyWarning(msg);
      return;
    }

    if (authorsList.length === 0) {
      const msg = 'Please add at least one author';
      setMessage(msg);
      notifyWarning(msg);
      return;
    }    
    
    if (keywordsList.length === 0) {
      const msg = 'Please add at least one keyword';
      setMessage(msg);
      notifyWarning(msg);
      return;
    }

    if (!abstract.trim()) {
      const msg = 'Please enter an abstract';
      setMessage(msg);
      notifyWarning(msg);
      return;
    }

    if (isPublished && !journal.trim()) {
      const msg = 'Please enter a journal name';
      setMessage(msg);
      notifyWarning(msg);
      return;
    }

    if (isPublished && hasPublisher && !publisher.trim()) {
      const msg = 'Please enter a publisher';
      setMessage(msg);
      notifyWarning(msg);
      return;
    }

    if (isPublished && hasDoi && !doi.trim()) {
      const msg = 'Please enter a DOI';
      setMessage(msg);
      notifyWarning(msg);
      return;
    }

    if (selectedSDGs.length === 0) {
      const msg = 'Please select at least one SDG';
      setMessage(msg);
      notifyWarning(msg);
      return;
    }

    setUploading(true);
    try {
      // Prepare additional data
      const additionalData = {
        journal: isPublished ? journal : '',
        isPublished,
        year,
        publisher: isPublished && hasPublisher ? publisher : '',
        authors: authorsList,
        tags: keywordsList,
        sdgs: selectedSDGs.map(sdgId => {
          const sdg = sdgOptions.find(s => s.id === sdgId);
          return sdg ? `${sdg.id}: ${sdg.name}` : String(sdgId);
        }),
        doi: isPublished && hasDoi ? doi : '', // Only include DOI when published and checked
        references,
        conferenceProceeding: isPublished && hasConference
      };

      // Upload all selected files
      await paperService.uploadMultiple(selectedFiles, userId, title, abstract, additionalData);
      setMessage(`${selectedFiles.length} paper(s) uploaded successfully!`);
      closeUploadModal();
      loadPapers(); // Refresh the list
    } catch (error) {
      const errorMsg = 'Upload failed: ' + error.message;
      setMessage(errorMsg);
    } finally {
      setUploading(false);
    }
  };

  const handleUpdate = async (event) => {
    event.preventDefault();
    
    if (authorsList.length === 0) {
      setMessage('Please add at least one author');
      return;
    }    
    
    if (keywordsList.length === 0) {
      setMessage('Please add at least one keyword');
      return;
    }

    if (!abstract.trim()) {
      setMessage('Please enter an abstract');
      return;
    }

    if (isPublished && !journal.trim()) {
      setMessage('Please enter a journal name');
      return;
    }

    if (isPublished && hasPublisher && !publisher.trim()) {
      setMessage('Please enter a publisher');
      return;
    }

    if (isPublished && hasDoi && !doi.trim()) {
      setMessage('Please enter a DOI');
      return;
    }

    if (selectedSDGs.length === 0) {
      setMessage('Please select at least one SDG');
      return;
    }

    setUploading(true);
    try {
      // Prepare updated data
      const updatedData = {
        title,
        abstract,
        description: abstract, // For backward compatibility
        journal: isPublished ? journal : '',
        isPublished,
        year,
        publisher: isPublished && hasPublisher ? publisher : '',
        authors: authorsList,
        tags: keywordsList,
        keywords: keywordsList, // For backward compatibility
        sdgs: selectedSDGs.map(sdgId => {
          const sdg = sdgOptions.find(s => s.id === sdgId);
          return sdg ? `${sdg.id}: ${sdg.name}` : String(sdgId);
        }),
        doi: isPublished && hasDoi ? doi : '',
        references,
        conferenceProceeding: isPublished && hasConference
      };

      const result = await paperService.updatePaper(selectedPaper.id, userId, updatedData);
      
      // Show specific success message based on user's role
      if (selectedPaper.isOwner) {
        setMessage('Paper updated successfully as main author!');
      } else if (selectedPaper.isCoAuthor) {
        setMessage('Paper updated successfully as a co-author!');
      } else {
        setMessage('Paper updated successfully!');
      }
      
      closeEditModal();
      loadPapers(); // Refresh the list
    } catch (error) {
      setMessage('Update failed: ' + (error.message || 'Unknown error'));
    } finally {
      setUploading(false);
    }
  };

  const closePreviewModal = () => {
    setIsPreviewOpen(false);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setPreviewUrl(null);
  };

  const handlePreview = async (paper) => {
    try {
      if (!paper?.id) return;

      setPreviewLoading(true);

      // Revoke any previous preview URL to avoid memory leaks
      if (previewUrl) URL.revokeObjectURL(previewUrl);

      const response = await paperService.previewPaper(paper.id);
      const url = window.URL.createObjectURL(response.data);
      setPreviewUrl(url);
      setIsPreviewOpen(true);
    } catch (error) {
      setMessage('Preview failed: ' + (error.message || error));
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleDelete = async (paper) => {
    if (window.confirm(`Are you sure you want to delete "${paper.title}"?`)) {
      try {
        await paperService.deletePaper(paper.id, userId);
        setMessage('Paper deleted successfully');
        loadPapers(); // Refresh the list
      } catch (error) {
        setMessage('Delete failed: ' + error.message);
      }
    }
  };

  const togglePaperSelection = (paperId) => {
    setSelectedPapersForDownload(prev => 
      prev.includes(paperId) 
        ? prev.filter(id => id !== paperId)
        : [...prev, paperId]
    );
  };

  const toggleSelectAll = () => {
    if (selectedPapersForDownload.length === papers.length) {
      setSelectedPapersForDownload([]);
    } else {
      setSelectedPapersForDownload(papers.map(paper => paper.id));
    }
  };

  const handleBulkDownload = async () => {
    if (selectedPapersForDownload.length === 0) {
      setMessage('Please select at least one paper to download');
      return;
    }

    setDownloading(true);
    try {
      const result = await paperService.downloadMultiple(selectedPapersForDownload, userId);
      setMessage(`Successfully downloaded ${result.downloaded} file(s)${result.denied > 0 ? ` (${result.denied} access denied)` : ''}`);
      setSelectedPapersForDownload([]);
    } catch (error) {
      setMessage('Bulk download failed: ' + error.message);
    } finally {
      setDownloading(false);
    }
  };

  const formatFileSize = (bytes) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  const getSDGName = (sdgId) => {
    const sdg = sdgOptions.find(s => s.id === sdgId);
    return sdg ? sdg.name : `SDG ${sdgId}`;
  };

  // Helper method to render author search UI
  const renderAuthorSearchUI = () => {
    return (
      <>
        <div className="search-input-container">
          <div className="search-input-wrapper">
            <i className="fas fa-search search-icon"></i>
            <input
              type="text"
              value={authorSearchTerm}
              onChange={(e) => setAuthorSearchTerm(e.target.value)}
              placeholder="Search authors by name, email, or department..."
              className="form-input search-input"
            />
            {authorSearchTerm && (
              <button 
                className="clear-search-btn"
                onClick={() => setAuthorSearchTerm('')}
                title="Clear search"
              >
                <i className="fas fa-times"></i>
              </button>
            )}
          </div>
        </div>
        
        {/* Searchable Author Results */}
        {authorSearchTerm.length > 0 && filteredUsers.length > 0 && (
          <div className="author-search-results">
            {filteredUsers.map((user) => {
              const isCurrentUser = (user._id || user.id) === userId;
              const isAlreadyAdded = authorsList.some(author => author.userId === (user._id || user.id));
              const userFullName = formatUserName(user);
              
              return (
                <div 
                  key={user._id || user.id}
                  className={`author-search-item ${isCurrentUser || isAlreadyAdded ? 'disabled' : ''}`}
                  onClick={() => {
                    if (!isCurrentUser && !isAlreadyAdded) {
                      setSelectedUserId(user._id || user.id);
                      addAuthor();
                    }
                  }}
                  title={
                    isCurrentUser 
                      ? "This is you (already added as main author)" 
                      : isAlreadyAdded 
                      ? "Already added as a co-author" 
                      : "Click to add as co-author"
                  }
                >
                  <div className="author-info">
                    <div className="author-name">{userFullName}</div>
                    <div className="author-email">{user.email}</div>
                    {user.department && <div className="author-department">{user.department}</div>}
                  </div>
                  {!isCurrentUser && !isAlreadyAdded && (
                    <div className="add-author-icon">
                      <i className="fas fa-plus-circle"></i>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
        
        {/* Show message when no results found */}
        {authorSearchTerm.length > 0 && filteredUsers.length === 0 && (
          <div className="no-authors-found">
            No authors found matching "{authorSearchTerm}"
          </div>
        )}
      </>
    );
  };

  return (
    <div className="manage-papers-container">
      <div className="page-header">
        <button
          onClick={() => navigate(-1)}
          className="back-button"
        >
          ← Back
        </button>
        <h1 className="page-title">My Submissions</h1>
      </div>
      
      {!userId ? (
        <div className="alert alert-warning">
          <p>Please log in to access your papers.</p>
          <button
            onClick={() => navigate('/signin')}
            className="upload-button"
            style={{ marginTop: '12px' }}
          >
            Go to Sign In
          </button>
        </div>
      ) : (
        <>
          {message && (
            <div className={`alert ${message.includes('Error') || message.includes('failed') ? 'alert-error' : 'alert-success'}`}>
              {message}
            </div>
          )}

          {/* Table Section */}
          <div className={`papers-table-section ${papers.length === 0 ? 'empty-submissions' : 'has-submissions'}`}>
            <div className="section-header">
              <h2 className="section-title">My Research Submissions</h2>
              <button
                onClick={openUploadModal}
                className="upload-button"
              >
                <i className="fas fa-cloud-upload-alt"></i> Upload New Paper
              </button>
            </div>

            {loading ? (
              <div className="loading">Loading your papers...</div>
            ) : papers.length === 0 ? (
              <div className="empty-state">
                <div className="empty-state-card">
                  <div className="empty-state-icon" aria-hidden="true">
                    <i className="fas fa-file-signature"></i>
                  </div>
                  <div className="empty-state-title">No papers uploaded yet</div>
                  <div className="empty-state-text">
                    Share your research with the academic community
                    <br />
                    by uploading your first paper
                  </div>
                </div>
              </div>
            ) : (
              <div className="papers-table-container">
                {/* Bulk Download Controls */}
                {papers.length > 0 && (
                  <div className="bulk-actions-bar">
                    <div className="bulk-select-info">
                      <input
                        type="checkbox"
                        checked={selectedPapersForDownload.length === papers.length && papers.length > 0}
                        onChange={toggleSelectAll}
                        id="selectAllCheckbox"
                      />
                      <label htmlFor="selectAllCheckbox">
                        Select All ({selectedPapersForDownload.length}/{papers.length})
                      </label>
                    </div>
                    {selectedPapersForDownload.length > 0 && (
                      <button
                        onClick={handleBulkDownload}
                        disabled={downloading}
                        className="bulk-download-button"
                      >
                        {downloading ? (
                          <><i className="fas fa-spinner fa-spin"></i> Downloading...</>
                        ) : (
                          <><i className="fas fa-download"></i> Download ({selectedPapersForDownload.length})</>
                        )}
                      </button>
            )}
          </div>
                )}
                
                <table className="papers-table">
                  <thead>
                    <tr>
                      <th className="checkbox-column">
                        <input
                          type="checkbox"
                          checked={selectedPapersForDownload.length === papers.length && papers.length > 0}
                          onChange={toggleSelectAll}
                          title="Select all papers"
                        />
                      </th>
                      <th>Title</th>
                      <th>Journal / Year</th>
                      <th>Authors</th>
                      <th>File Details</th>
                      <th>Upload Date</th>
                      <th>Role</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {papers.map((paper, index) => (
                      <tr key={index} className={paper.isCoAuthor ? 'co-author-row' : ''}>
                        <td className="checkbox-column">
                          <input
                            type="checkbox"
                            checked={selectedPapersForDownload.includes(paper.id)}
                            onChange={() => togglePaperSelection(paper.id)}
                          />
                        </td>
                        <td>
                          <div className="paper-title">{paper.title}</div>
                          <div className="paper-tags">
                            {paper.tags && paper.tags.length > 0 ? (
                              paper.tags.map((tag, i) => (
                                <span key={`tag-${i}`} className="tag">{tag}</span>
                              ))
                            ) : paper.keywords && paper.keywords.length > 0 ? (
                              paper.keywords.map((keyword, i) => (
                                <span key={`tag-${i}`} className="tag">{keyword}</span>
                              ))
                            ) : null}
                            
                            {paper.sdgs && paper.sdgs.length > 0 && paper.sdgs.map((sdg, i) => {
                              const sdgVal = typeof sdg === 'object' ? (sdg.name || sdg.id) : sdg;
                              return (
                                <span key={`sdg-${i}`} className="tag" style={{ backgroundColor: 'var(--royal-velvet-bg)', color: 'var(--royal-velvet)', border: '1px solid rgba(128, 0, 0, 0.2)' }}>
                                  SDG {sdgVal}
                               </span>
                              );
                            })}

                            {(!paper.tags || paper.tags.length === 0) && (!paper.keywords || paper.keywords.length === 0) && (!paper.sdgs || paper.sdgs.length === 0) && (
                              <span className="no-tags">No keywords or SDGs</span>
                            )}
                          </div>
                        </td>
                        <td>
                          {paper.journal || 'N/A'}
                          <br />
                          {paper.year || 'N/A'}
                        </td>
                        <td>
                          {paper.authors && paper.authors.length > 0 ? (
                            <div>
                              {paper.authors.map((author, i) => (
                                <div key={i}>
                                  {typeof author === 'object' 
                                    ? author.name || 'Unknown Author' 
                                    : String(author) || 'Unknown Author'}
                                </div>
                              ))}
                            </div>
                          ) : 'No authors listed'}
                        </td>
                        <td>
                          <div>{paper.filename}</div>
                          <div className="file-size">{formatFileSize(paper.size)}</div>
                        </td>
                        <td>
                          {formatDate(paper.uploadDate)}
                        </td>
                        <td>
                          {paper.isOwner ? (
                            <span className="badge badge-primary">Main Author</span>
                          ) : paper.isCoAuthor ? (
                            <span className="badge badge-secondary">Co-author</span>
                          ) : (
                            <span className="badge badge-light">Contributor</span>
                          )}
                        </td>
                        <td>
                          {paper.approvalStatus === 'pending' ? (
                            <span className="badge badge-warning">Pending Review</span>
                          ) : paper.approvalStatus === 'approved' ? (
                            <span className="badge badge-success">Approved</span>
                          ) : paper.approvalStatus === 'rejected' ? (
                            <span className="badge badge-danger">Rejected</span>
                          ) : (
                            <span className="badge badge-success">Approved</span>
                          )}
                        </td>
                        <td className="actions-cell">
                          {paper.approvalStatus !== 'pending' && (
                            <button
                          onClick={() => handlePreview(paper)}
                              className="action-button preview-button"
                              title="Preview Paper"
                            >
                              <i className="fas fa-file-pdf"></i>
                            </button>
                          )}
                          {/* Edit button is available for both owners and co-authors */}
                          {(paper.isOwner || paper.isCoAuthor) && (
                            <button
                              onClick={() => openEditModal(paper)}
                              className="action-button edit-button"
                              title={paper.isOwner ? "Edit Paper" : "Edit as Co-author"}
                            >
                              <i className="fas fa-edit"></i>
                            </button>
                          )}
                          {paper.isOwner && (
                            <button
                              onClick={() => handleDelete(paper)}
                              className="action-button delete-button"
                              title="Delete Paper"
                            >
                              <i className="fas fa-trash"></i>
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Upload Modal */}
          {showUploadModal && (
            <div className="modal-overlay">
              <div className="modal-container">
                <div className="modal-header">
                  <h2>Upload New Research Paper</h2>
                  <button className="close-button" onClick={closeUploadModal}>×</button>
                </div>
                
                
                {paperQueue.length > 0 && (
                  <div className="paper-queue-section" style={{ padding: '15px 20px', backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', marginBottom: '20px' }}>
                    <h3 style={{ fontSize: '16px', fontWeight: '600', marginBottom: '10px', color: '#2d3748' }}>Added Papers ({paperQueue.length})</h3>
                    <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                      {paperQueue.map((p, idx) => (
                        <li key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px', backgroundColor: 'white', borderRadius: '6px', marginBottom: '8px', border: '1px solid #e2e8f0', borderLeft: editingQueueIndex === idx ? '4px solid var(--royal-velvet)' : '1px solid #e2e8f0' }}>
                          <div style={{ flex: 1, overflow: 'hidden' }}>
                            <div style={{ fontWeight: '500', color: '#1a202c', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.title}</div>
                            <div style={{ fontSize: '12px', color: '#718096' }}>{p.category} • {p.files.length} file(s)</div>
                          </div>
                          <div style={{ display: 'flex', gap: '8px' }}>
                            <button type="button" onClick={() => handleEditQueueItem(idx)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#4a5568', padding: '5px' }} title="Edit">
                              <i className="fas fa-edit"></i>
                            </button>
                            <button type="button" onClick={() => handleDeleteQueueItem(idx)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#e53e3e', padding: '5px' }} title="Delete">
                              <i className="fas fa-trash"></i>
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <form onSubmit={handleSubmitAll} className="upload-form">
                  {/* Title */}
                  <div className="form-group">
                    <label className="form-label">
                      Title <span className="required">*</span>
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="form-input"
                      placeholder="Enter paper title"
                      required
                    />
                  </div>

                  {/* Abstract */}
                  <div className="form-group">
                    <label className="form-label">
                      Abstract <span className="required">*</span>
                    </label>
                    <textarea
                      value={abstract}
                      onChange={(e) => setAbstract(e.target.value)}
                      className="form-textarea"
                      placeholder="Enter paper abstract"
                      rows={4}
                      required
                    />
                  </div>

                  {/* Category */}
                  <div className="form-group">
                    <label className="form-label">
                      Category <span className="required">*</span>
                    </label>
                    <div className="radio-group" style={{ display: 'flex', gap: '20px', marginTop: '8px' }}>
                      <label className="radio-label">
                        <input
                          type="radio"
                          name="category"
                          value="Computer Science"
                          checked={category === 'Computer Science'}
                          onChange={() => setCategory('Computer Science')}
                          required
                        />
                        Computer Science
                      </label>
                      <label className="radio-label">
                        <input
                          type="radio"
                          name="category"
                          value="Information Technology"
                          checked={category === 'Information Technology'}
                          onChange={() => setCategory('Information Technology')}
                          required
                        />
                        Information Technology
                      </label>
                    </div>
                  </div>

                  {/* Keywords */}
                  <div className="dynamic-input-group">
                    <label className="form-label">
                      Keywords <span className="required">*</span>
                    </label>
                    <div className="input-with-button">
                      <input
                        type="text"
                        value={currentKeyword}
                        onChange={(e) => setCurrentKeyword(e.target.value)}
                        onKeyPress={(e) => e.key === 'Enter' && (e.preventDefault(), addKeyword())}
                        className="form-input"
                        placeholder="Keyword"
                      />
                      <button
                        type="button"
                        onClick={addKeyword}
                        className="add-button"
                      >
                        + Add Keyword
                      </button>
                    </div>
                    <div className="tag-list">
                      {keywordsList.map((keyword, index) => (
                        <div key={index} className="tag-item">
                          {keyword}
                          <button
                            type="button"
                            onClick={() => removeKeyword(index)}
                            className="remove-tag"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* SDG Selection */}
                  <div className="sdg-section">
                    <label className="form-label">
                      Sustainable Development Goals (SDGs) <span className="required">*</span>
                    </label>
                    <div className="form-label" style={{ fontSize: '12px', color: '#666', fontWeight: 'normal' }}>
                      Hold Ctrl (Windows) or Command (Mac) to select multiple SDGs
                    </div>
                    <div className="sdg-grid">
                      {sdgOptions.map((sdg) => (
                        <div
                          key={sdg.id}
                          className={`sdg-item ${selectedSDGs.includes(sdg.id) ? 'selected' : ''}`}
                          onClick={() => handleSDGChange(sdg.id)}
                          title={getSDGDescription(sdg.id)}
                        >
                          <input
                            type="checkbox"
                            checked={selectedSDGs.includes(sdg.id)}
                            onChange={() => {}} // Handled by onClick
                            className="sdg-checkbox"
                          />
                          <span className="sdg-text">{sdg.id}: {sdg.name}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Authors */}
                  <div className="dynamic-input-group">
                    <label className="form-label">
                      Authors <span className="required">*</span>
                    </label>
                    <div className="author-input-container">
                      {renderAuthorSearchUI()}
                    </div>
                    <div className="authors-table-container">
                      {authorsList.length > 0 && (
                        <table className="authors-table">
                          <thead>
                            <tr>
                              <th>Author Name</th>
                              <th>Email</th>
                              <th>Contact Number</th>
                              <th>Role</th>
                              <th>Actions</th>
                            </tr>
                          </thead>
                          <tbody>
                            {authorsList.map((author, index) => (
                              <tr key={index}>
                                <td>{author.name}</td>
                                <td>{author.email}</td>
                                <td>{author.phone}</td>
                                <td>{author.userId === userId ? "Main Author" : "Co-author"}</td>
                                <td>
                                  <button
                                    type="button"
                                    onClick={() => removeAuthor(index)}
                                    className="remove-tag"
                                    disabled={author.userId === userId} // Disable remove for current user
                                    title={author.userId === userId ? "Cannot remove yourself as author" : "Remove co-author"}
                                  >
                                    ×
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </div>
                  </div>

                  {/* Journal, Publisher */}
                  <div className="multi-input-section">
                    <div className="form-group">
                      <label className="form-label">
                        Journal
                      </label>
                      <div>
                        <div className="radio-group">
                          <p>Is the paper already published? <span className="required">*</span></p>
                          <label className="radio-label">
                            <input
                              type="radio"
                              name="isPublished"
                              value="yes"
                              checked={isPublished === true}
                              onChange={() => setIsPublished(true)}
                              required
                            />
                            Yes
                          </label>
                          <label className="radio-label">
                            <input
                              type="radio"
                              name="isPublished"
                              value="no"
                              checked={isPublished === false}
                              onChange={() => setIsPublished(false)}
                              required
                            />
                            No
                          </label>
                        </div>
                      </div>
                      {isPublished && (
                        <>
                          <input
                            type="text"
                            value={journal}
                            onChange={(e) => setJournal(e.target.value)}
                            className="form-input"
                            placeholder="e.g., IEEE Transactions on Neural Networks"
                            required={isPublished}
                          />
                          
                          {/* Publisher Radio Button */}
                          <div className="form-group" style={{ marginTop: '15px' }}>
                            <div className="radio-group">
                              <p>Does the paper have a publisher? <span className="required">*</span></p>
                              <label className="radio-label">
                                <input
                                  type="radio"
                                  name="hasPublisher"
                                  value="yes"
                                  checked={hasPublisher === true}
                                  onChange={() => setHasPublisher(true)}
                                  required
                                />
                                Yes
                              </label>
                              <label className="radio-label">
                                <input
                                  type="radio"
                                  name="hasPublisher"
                                  value="no"
                                  checked={hasPublisher === false}
                                  onChange={() => setHasPublisher(false)}
                                  required
                                />
                                No
                              </label>
                            </div>
                            
                            {hasPublisher && (
                              <div style={{ marginTop: '10px' }}>
                                <label className="form-label">Publisher</label>
                                <input
                                  type="text"
                                  value={publisher}
                                  onChange={(e) => setPublisher(e.target.value)}
                                  className="form-input"
                                  placeholder="e.g., IEEE, ACM, Springer"
                                  required={hasPublisher}
                                />
                              </div>
                            )}
                          </div>
                          
                          {/* DOI Radio Button */}
                          <div className="form-group" style={{ marginTop: '15px' }}>
                            <div className="radio-group">
                              <p>Does the paper have a DOI? <span className="required">*</span></p>
                              <label className="radio-label">
                                <input
                                  type="radio"
                                  name="hasDoi"
                                  value="yes"
                                  checked={hasDoi === true}
                                  onChange={() => setHasDoi(true)}
                                  required
                                />
                                Yes
                              </label>
                              <label className="radio-label">
                                <input
                                  type="radio"
                                  name="hasDoi"
                                  value="no"
                                  checked={hasDoi === false}
                                  onChange={() => setHasDoi(false)}
                                  required
                                />
                                No
                              </label>
                            </div>
                            
                            {hasDoi && (
                              <div style={{ marginTop: '10px' }}>
                                <label className="form-label">DOI</label>
                                <input
                                  type="text"
                                  value={doi}
                                  onChange={(e) => setDoi(e.target.value)}
                                  className="form-input"
                                  placeholder="e.g., 10.1000/182 (leave blank to auto-generate)"
                                  required={hasDoi}
                                />
                              </div>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="multi-input-section">
                    <div className="form-group">
                      <label className="form-label">
                        Year <span className="required">*</span>
                      </label>
                      <input
                        type="text"
                        value={year}
                        onChange={(e) => setYear(e.target.value)}
                        className="form-input"
                        placeholder="2025"
                        required
                      />
                    </div>

                    {!isPublished && (
                      <div className="form-group">
                        <label className="form-label">Publisher</label>
                        <input
                          type="text"
                          value={publisher}
                          onChange={(e) => setPublisher(e.target.value)}
                          className="form-input"
                          placeholder="e.g., IEEE, ACM, Springer"
                        />
                      </div>
                    )}
                  </div>

                  {/* Conference Proceeding with Radio Buttons - Only shown when paper is published */}
                  {isPublished && (
                    <div className="form-group">
                      <div className="radio-group">
                        <p>Is this paper from a conference proceeding? <span className="required">*</span></p>
                        <label className="radio-label">
                          <input
                            type="radio"
                            name="hasConference"
                            value="yes"
                            checked={hasConference === true}
                            onChange={() => {
                              setHasConference(true);
                              setConferenceProceeding(true);
                            }}
                            required
                          />
                          Yes
                        </label>
                        <label className="radio-label">
                          <input
                            type="radio"
                            name="hasConference"
                            value="no"
                            checked={hasConference === false}
                            onChange={() => {
                              setHasConference(false);
                              setConferenceProceeding(false);
                            }}
                            required
                          />
                          No
                        </label>
                      </div>
                    </div>
                  )}

                  {/* References */}
                  <div className="form-group">
                    <label className="form-label">References</label>
                    <textarea
                      value={references}
                      onChange={(e) => setReferences(e.target.value)}
                      className="form-textarea"
                      placeholder="Enter paper references"
                      rows={4}
                    />
                  </div>

                  {/* File Upload - moved to the bottom */}
                  <div className="file-upload-section">
                    <label className="form-label">
                      Paper Files (PDF, DOCX) <span className="required">*</span>
                    </label>
                    
                    {(!selectedFiles || selectedFiles.length === 0) ? (
                      <>
                        <div 
                          className={`file-drop-zone ${dragOver ? 'drag-over' : ''}`}
                          onDragOver={handleDragOver}
                          onDragLeave={handleDragLeave}
                          onDrop={handleDrop}
                          onClick={() => document.getElementById('fileInput').click()}
                        >
                          <div className="upload-icon">
                            <i className="fas fa-cloud-upload-alt"></i>
                          </div>
                          <div className="upload-text">Upload your research papers</div>
                          <div className="file-types">PDF and DOCX files, up to 500MB each</div>
                        </div>
                        <input
                          id="fileInput"
                          type="file"
                          accept=".pdf,.docx,.doc"
                          onChange={handleFileInputChange}
                          className="hidden-file-input"
                        />
                      </>
                    ) : (
                      <>
                        <div className="selected-files-container">
                          <div className="selected-files-list">
                            {selectedFiles.map((file, index) => (
                              <div key={index} className="selected-file-item">
                                <div className="file-icon">
                                  <i className={`fas ${file.type === 'application/pdf' ? 'fa-file-pdf' : 'fa-file-word'}`}></i>
                                </div>
                                <div className="file-details">
                                  <div className="file-name" title={file.name}>{file.name}</div>
                                  <div className="file-size">{formatFileSize(file.size)}</div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => removeSelectedFile(index)}
                                  className="remove-file-btn"
                                  title="Remove file"
                                >
                                  <i className="fas fa-trash"></i>
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      </>
                    )}
                  </div>

                  {/* Form Actions */}
                  <div className="form-actions" style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
                    <button
                      type="button"
                      onClick={closeUploadModal}
                      className="cancel-button"
                    >
                      Cancel
                    </button>
                    <div style={{ display: 'flex', gap: '10px' }}>
                      <button
                        type="button"
                        onClick={handleAddAnother}
                        className="upload-button"
                        style={{ backgroundColor: '#4a5568' }}
                      >
                        <i className="fas fa-plus"></i> Add Another Research
                      </button>
                      <button
                        type="button"
                        onClick={handleSubmitAll}
                        disabled={uploading || (paperQueue.length === 0 && (!title || !abstract || !category || selectedFiles.length === 0))}
                        className="upload-button"
                      >
                        {uploading ? 
                          <><i className="fas fa-spinner fa-spin"></i> Submitting...</> : 
                          <><i className="fas fa-paper-plane"></i> Submit All Papers</>
                        }
                      </button>
                    </div>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Edit Modal */}
          {showEditModal && selectedPaper && (
            <div className="modal-overlay">
              <div className="modal-container">
                <div className="modal-header">
                  <h2>
                    {selectedPaper.isOwner ? 'Edit Research Paper' : 'Edit Research Paper as Co-author'}
                    {selectedPaper.isCoAuthor && (
                      <span className="badge badge-secondary" style={{ marginLeft: '10px', fontSize: '0.7em' }}>
                        Co-author Mode
                      </span>
                    )}
                  </h2>
                  <button className="close-button" onClick={closeEditModal}>×</button>
                </div>
                
                <form onSubmit={handleUpdate} className="upload-form">
                  {/* Title */}
                  <div className="form-group">
                    <label className="form-label">
                      Title <span className="required">*</span>
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="form-input"
                      placeholder="Enter paper title"
                      required
                    />
                  </div>

                  {/* Abstract */}
                  <div className="form-group">
                    <label className="form-label">
                      Abstract <span className="required">*</span>
                    </label>
                    <textarea
                      value={abstract}
                      onChange={(e) => setAbstract(e.target.value)}
                      className="form-textarea"
                      placeholder="Enter paper abstract"
                      rows={4}
                      required
                    />
                  </div>

                  {/* Category */}
                  <div className="form-group">
                    <label className="form-label">
                      Category <span className="required">*</span>
                    </label>
                    <div className="radio-group" style={{ display: 'flex', gap: '20px', marginTop: '8px' }}>
                      <label className="radio-label">
                        <input
                          type="radio"
                          name="category"
                          value="Computer Science"
                          checked={category === 'Computer Science'}
                          onChange={() => setCategory('Computer Science')}
                          required
                        />
                        Computer Science
                      </label>
                      <label className="radio-label">
                        <input
                          type="radio"
                          name="category"
                          value="Information Technology"
                          checked={category === 'Information Technology'}
                          onChange={() => setCategory('Information Technology')}
                          required
                        />
                        Information Technology
                      </label>
                    </div>
                  </div>

                  {/* Keywords */}
                  <div className="dynamic-input-group">
                    <label className="form-label">
                      Keywords <span className="required">*</span>
                    </label>
                    <div className="input-with-button">
                      <input
                        type="text"
                        value={currentKeyword}
                        onChange={(e) => setCurrentKeyword(e.target.value)}
                        onKeyPress={(e) => e.key === 'Enter' && (e.preventDefault(), addKeyword())}
                        className="form-input"
                        placeholder="Keyword"
                      />
                      <button
                        type="button"
                        onClick={addKeyword}
                        className="add-button"
                      >
                        + Add Keyword
                      </button>
                    </div>
                    <div className="tag-list">
                      {keywordsList.map((keyword, index) => (
                        <div key={index} className="tag-item">
                          {keyword}
                          <button
                            type="button"
                            onClick={() => removeKeyword(index)}
                            className="remove-tag"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* SDG Selection */}
                  <div className="sdg-section">
                    <label className="form-label">
                      Sustainable Development Goals (SDGs) <span className="required">*</span>
                    </label>
                    <div className="form-label" style={{ fontSize: '12px', color: '#666', fontWeight: 'normal' }}>
                      Hold Ctrl (Windows) or Command (Mac) to select multiple SDGs
                    </div>
                    <div className="sdg-grid">
                      {sdgOptions.map((sdg) => (
                        <div
                          key={sdg.id}
                          className={`sdg-item ${selectedSDGs.includes(sdg.id) ? 'selected' : ''}`}
                          onClick={() => handleSDGChange(sdg.id)}
                          title={getSDGDescription(sdg.id)}
                        >
                          <input
                            type="checkbox"
                            checked={selectedSDGs.includes(sdg.id)}
                            onChange={() => {}} // Handled by onClick
                            className="sdg-checkbox"
                          />
                          <span className="sdg-text">{sdg.id}: {sdg.name}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Authors */}
                  <div className="dynamic-input-group">
                    <label className="form-label">
                      Authors <span className="required">*</span>
                    </label>
                    <div className="author-input-container">
                      {renderAuthorSearchUI()}
                    </div>
                    <div className="authors-table-container">
                      {authorsList.length > 0 && (
                        <table className="authors-table">
                          <thead>
                            <tr>
                              <th>Author Name</th>
                              <th>Email</th>
                              <th>Contact Number</th>
                              <th>Role</th>
                              <th>Actions</th>
                            </tr>
                          </thead>
                          <tbody>
                            {authorsList.map((author, index) => (
                              <tr key={index}>
                                <td>{author.name}</td>
                                <td>{author.email}</td>
                                <td>{author.phone}</td>
                                <td>{author.userId === userId ? "Main Author" : "Co-author"}</td>
                                <td>
                                  <button
                                    type="button"
                                    onClick={() => removeAuthor(index)}
                                    className="remove-tag"
                                    disabled={author.userId === userId} // Disable remove for current user
                                    title={author.userId === userId ? "Cannot remove yourself as author" : "Remove co-author"}
                                  >
                                    ×
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </div>
                  </div>

                  {/* Journal, Publisher */}
                  <div className="multi-input-section">
                    <div className="form-group">
                      <label className="form-label">
                        Journal
                      </label>
                      <div>
                        <div className="radio-group">
                          <p>Is the paper already published? <span className="required">*</span></p>
                          <label className="radio-label">
                            <input
                              type="radio"
                              name="isPublished"
                              value="yes"
                              checked={isPublished === true}
                              onChange={() => setIsPublished(true)}
                              required
                            />
                            Yes
                          </label>
                          <label className="radio-label">
                            <input
                              type="radio"
                              name="isPublished"
                              value="no"
                              checked={isPublished === false}
                              onChange={() => setIsPublished(false)}
                              required
                            />
                            No
                          </label>
                        </div>
                      </div>
                      {isPublished && (
                        <>
                          <input
                            type="text"
                            value={journal}
                            onChange={(e) => setJournal(e.target.value)}
                            className="form-input"
                            placeholder="e.g., IEEE Transactions on Neural Networks"
                            required={isPublished}
                          />
                          
                          {/* Publisher Radio Button */}
                          <div className="form-group" style={{ marginTop: '15px' }}>
                            <div className="radio-group">
                              <p>Does the paper have a publisher? <span className="required">*</span></p>
                              <label className="radio-label">
                                <input
                                  type="radio"
                                  name="hasPublisher"
                                  value="yes"
                                  checked={hasPublisher === true}
                                  onChange={() => setHasPublisher(true)}
                                  required
                                />
                                Yes
                              </label>
                              <label className="radio-label">
                                <input
                                  type="radio"
                                  name="hasPublisher"
                                  value="no"
                                  checked={hasPublisher === false}
                                  onChange={() => setHasPublisher(false)}
                                  required
                                />
                                No
                              </label>
                            </div>
                            
                            {hasPublisher && (
                              <div style={{ marginTop: '10px' }}>
                                <label className="form-label">Publisher</label>
                                <input
                                  type="text"
                                  value={publisher}
                                  onChange={(e) => setPublisher(e.target.value)}
                                  className="form-input"
                                  placeholder="e.g., IEEE, ACM, Springer"
                                  required={hasPublisher}
                                />
                              </div>
                            )}
                          </div>
                          
                          {/* DOI Radio Button */}
                          <div className="form-group" style={{ marginTop: '15px' }}>
                            <div className="radio-group">
                              <p>Does the paper have a DOI? <span className="required">*</span></p>
                              <label className="radio-label">
                                <input
                                  type="radio"
                                  name="hasDoi"
                                  value="yes"
                                  checked={hasDoi === true}
                                  onChange={() => setHasDoi(true)}
                                  required
                                />
                                Yes
                              </label>
                              <label className="radio-label">
                                <input
                                  type="radio"
                                  name="hasDoi"
                                  value="no"
                                  checked={hasDoi === false}
                                  onChange={() => setHasDoi(false)}
                                  required
                                />
                                No
                              </label>
                            </div>
                            
                            {hasDoi && (
                              <div style={{ marginTop: '10px' }}>
                                <label className="form-label">DOI</label>
                                <input
                                  type="text"
                                  value={doi}
                                  onChange={(e) => setDoi(e.target.value)}
                                  className="form-input"
                                  placeholder="e.g., 10.1000/182 (leave blank to auto-generate)"
                                  required={hasDoi}
                                />
                              </div>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="multi-input-section">
                    <div className="form-group">
                      <label className="form-label">
                        Year <span className="required">*</span>
                      </label>
                      <input
                        type="text"
                        value={year}
                        onChange={(e) => setYear(e.target.value)}
                        className="form-input"
                        placeholder="2025"
                        required
                      />
                    </div>

                    {!isPublished && (
                      <div className="form-group">
                        <label className="form-label">Publisher</label>
                        <input
                          type="text"
                          value={publisher}
                          onChange={(e) => setPublisher(e.target.value)}
                          className="form-input"
                          placeholder="e.g., IEEE, ACM, Springer"
                        />
                      </div>
                    )}
                  </div>

                  {/* Conference Proceeding with Radio Buttons - Only shown when paper is published */}
                  {isPublished && (
                    <div className="form-group">
                      <div className="radio-group">
                        <p>Is this paper from a conference proceeding? <span className="required">*</span></p>
                        <label className="radio-label">
                          <input
                            type="radio"
                            name="hasConference"
                            value="yes"
                            checked={hasConference === true}
                            onChange={() => {
                              setHasConference(true);
                              setConferenceProceeding(true);
                            }}
                            required
                          />
                          Yes
                        </label>
                        <label className="radio-label">
                          <input
                            type="radio"
                            name="hasConference"
                            value="no"
                            checked={hasConference === false}
                            onChange={() => {
                              setHasConference(false);
                              setConferenceProceeding(false);
                            }}
                            required
                          />
                          No
                        </label>
                      </div>
                    </div>
                  )}

                  {/* References */}
                  <div className="form-group">
                    <label className="form-label">References</label>
                    <textarea
                      value={references}
                      onChange={(e) => setReferences(e.target.value)}
                      className="form-textarea"
                      placeholder="Enter paper references"
                      rows={4}
                    />
                  </div>

                  {/* Form Actions */}
                  <div className="form-actions">
                    <button
                      type="button"
                      onClick={closeEditModal}
                      className="cancel-button"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={uploading || !title || !abstract || (isPublished && !journal) || authorsList.length === 0 || keywordsList.length === 0 || selectedSDGs.length === 0}
                      className="upload-button"
                    >
                      {uploading ? 
                        <><i className="fas fa-spinner fa-spin"></i> Saving...</> : 
                        <><i className="fas fa-save"></i> Save Changes</>
                      }
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Preview Modal */}
          {isPreviewOpen && (
            <div className="modal-overlay">
              <div className="modal-container" style={{ maxWidth: '1100px' }}>
                <div className="modal-header">
                  <h2>Research Paper Preview</h2>
                  <button className="close-button" onClick={closePreviewModal}>×</button>
                </div>
                <div style={{ padding: '10px 20px' }}>
                  {previewLoading ? (
                    <div>Loading preview...</div>
                  ) : (
                    <iframe
                      title="Research Paper Preview"
                      src={previewUrl || undefined}
                      style={{ width: '100%', height: '70vh', border: 0 }}
                    />
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default ManagePapers;
