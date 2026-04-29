const express = require('express');
const multer = require('multer');
const { GridFSBucket } = require('mongodb');
const mongoose = require('mongoose');
const crypto = require('crypto');
const User = require('../models/User');
const PaperRequest = require('../models/PaperRequest');
const { requireAuth, optionalAuth, requireRole } = require('../middleware/auth');
const { encryptBuffer, createDecryptStream } = require('../utils/encryption');
const { writeAudit } = require('../utils/audit');
const emailService = require('../services/emailService');
const { validateResearchPaper } = require('../utils/paperValidation');
const router = express.Router();

const isPrivilegedRole = (role) => ['admin', 'moderator'].includes(role);

// Configure multer for memory storage
const upload = multer({ 
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 500 * 1024 * 1024, // 500MB limit (increased from 16MB)
  },
  fileFilter: (req, file, cb) => {
    // Only allow PDF and DOCX files
    const allowedTypes = [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/msword'
    ];
    
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only PDF and DOCX files are allowed'), false);
    }
  }
});

// Initialize GridFS
let gfs;
mongoose.connection.once('open', () => {
  gfs = new GridFSBucket(mongoose.connection.db, {
    bucketName: 'papers'
  });

  // Enforce content-based uniqueness at DB level (prevents race-condition duplicates).
  mongoose.connection.db.collection('papers.files')
    .createIndex({ 'metadata.fileHash': 1 }, { unique: true, sparse: true })
    .catch((error) => {
      console.error('Failed to ensure unique file hash index:', error.message);
    });
});

// Upload paper(s) - supports single or multiple file uploads
router.post('/upload', requireAuth, upload.array('papers', 10), async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ message: 'No files uploaded' });
    }

    const { title, description, journal, year, authors, tags, doi, publisher, sdgs, category } = req.body;
    const userId = req.user.id;

    // Parse JSON fields
    let parsedAuthors = [];
    let parsedTags = [];
    let parsedSDGs = [];
    
    try {
      if (authors) parsedAuthors = JSON.parse(authors);
      if (tags) parsedTags = JSON.parse(tags);
      if (sdgs) parsedSDGs = JSON.parse(sdgs);
    } catch (error) {
      return res.status(400).json({ message: 'Invalid authors, tags, or sdgs format' });
    }

    // Helper function to calculate file hash
    const calculateFileHash = (fileBuffer) => {
      return crypto.createHash('md5').update(fileBuffer).digest('hex');
    };

    const calculateIntegrityHash = (fileBuffer) => {
      return crypto.createHash('sha256').update(fileBuffer).digest('hex');
    };

    const seenHashesInRequest = new Set();

    // Process all files
    const uploadPromises = req.files.map(async (file) => {
      return new Promise(async (resolve, reject) => {
        try {
          // Step 1: Validate file content
          const validation = await validateResearchPaper(file, {
            title,
            description,
            tags: parsedTags,
            filename: file.originalname
          });
          if (!validation.valid) {
            return resolve({
              filename: file.originalname,
              success: false,
              error: validation.reason
            });
          }

          // Step 2: Calculate file hash
          const fileHash = calculateFileHash(file.buffer);
          const integritySha256 = calculateIntegrityHash(file.buffer);

          if (seenHashesInRequest.has(fileHash)) {
            return resolve({
              filename: file.originalname,
              success: false,
              error: 'Duplicate file detected in this upload batch. Please upload each paper only once.'
            });
          }
          seenHashesInRequest.add(fileHash);

          // Step 3: Check for duplicate files
          const existingFiles = await gfs.find({ 'metadata.fileHash': fileHash }).toArray();
          if (existingFiles && existingFiles.length > 0) {
            return resolve({
              filename: file.originalname,
              success: false,
              error: 'This file already exists in the repository. Upload cancelled to prevent duplicates.'
            });
          }

          // Step 4: Upload the file
          const encrypted = encryptBuffer(file.buffer, 'FILE_ENCRYPTION_KEY');
          const uploadStream = gfs.openUploadStream(file.originalname, {
            metadata: {
              userId: userId,
              title: title || file.originalname,
              description: description || '',
              category: category || '',
              journal: journal || '',
              year: year || new Date().getFullYear().toString(),
              publisher: publisher || '',
              authors: parsedAuthors,
              tags: parsedTags,
              sdgs: parsedSDGs,
              doi: doi === '' ? '' : (doi || `DOI-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`),
              uploadDate: new Date(),
              contentType: file.mimetype,
              size: file.size,
              fileHash: fileHash, // Store hash for deduplication
              integritySha256,
              fileEnc: encrypted.meta,
              isValidPaper: true,
              approvalStatus: 'pending', // Paper requires admin/moderator approval
              approvedBy: null,
              approvalDate: null,
              rejectionReason: null,
              impact: 0,
              clarity: 0,
              likes: 0,
              dislikes: 0,
              comments: 0,
              citationCount: 0,
              downloadCount: 0,
              userLikes: [],
              userDislikes: [],
              paperComments: []
            }
          });

          // Handle upload completion
          uploadStream.on('finish', () => {
            writeAudit(req, {
              action: 'paper.uploaded',
              result: 'success',
              targetType: 'Paper',
              targetId: uploadStream.id.toString(),
              details: { filename: file.originalname, size: file.size, approvalStatus: 'pending' }
            });
            resolve({
              fileId: uploadStream.id,
              filename: file.originalname,
              size: file.size,
              success: true,
              status: 'pending'
            });
          });

          // Handle upload error
          uploadStream.on('error', (error) => {
            if (error && error.code === 11000) {
              return resolve({
                filename: file.originalname,
                success: false,
                error: 'This file already exists in the repository. Upload cancelled to prevent duplicates.'
              });
            }
            resolve({
              filename: file.originalname,
              success: false,
              error: error.message
            });
          });

          // Write file to GridFS
          uploadStream.end(encrypted.ciphertext);
        } catch (error) {
          resolve({
            filename: file.originalname,
            success: false,
            error: error.message
          });
        }
      });
    });

    // Wait for all uploads to complete
    const uploadedFiles = await Promise.all(uploadPromises);
    
    // Count successful uploads
    const successCount = uploadedFiles.filter(f => f.success).length;
    const failedCount = uploadedFiles.filter(f => !f.success).length;

    // Prepare response message
    let message = '';
    const failedFiles = uploadedFiles.filter(f => !f.success);
    if (successCount > 0 && failedCount === 0) {
      message = `${successCount} file(s) uploaded successfully`;
    } else if (successCount > 0 && failedCount > 0) {
      message = `${successCount} file(s) uploaded, ${failedCount} file(s) failed`;
    } else {
      const firstFailureReason = failedFiles[0]?.error;
      message = firstFailureReason ? `All uploads failed: ${firstFailureReason}` : 'All uploads failed';
    }

    res.status(successCount > 0 ? 201 : 400).json({
      message: message,
      files: uploadedFiles,
      summary: {
        successful: successCount,
        failed: failedCount
      }
    });

  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Get user's papers (including papers where user is a co-author)
router.get('/user/:userId', requireAuth, async (req, res) => {
  try {
    const { userId } = req.params;
    if (userId !== req.user.id && !isPrivilegedRole(req.user.role)) {
      return res.status(403).json({ message: 'Access denied' });
    }
    
    // Find papers where user is the main author (show all, including pending)
    const ownedFiles = await gfs.find({ 'metadata.userId': userId }).toArray();
    
    // Find papers where user is a co-author (only approved)
    const coauthorFiles = await gfs.find({ 
      'metadata.authors.userId': userId,
      'metadata.approvalStatus': 'approved'
    }).toArray();
    
    // Get user's role to determine what papers to show
    const isAdminOrModerator = isPrivilegedRole(req.user.role);
    
    // Combine papers
    let allPaperFiles = [...ownedFiles];
    
    // Add co-authored papers if they aren't already included
    coauthorFiles.forEach(file => {
      if (!allPaperFiles.some(existingFile => existingFile._id.toString() === file._id.toString())) {
        allPaperFiles.push(file);
      }
    });
    
    const papers = allPaperFiles.map(file => {
      const isOwner = file.metadata.userId === userId;
      const isCoAuthor = file.metadata.authors && 
                        file.metadata.authors.some(author => 
                          author.userId === userId
                        );
      
      return {
        id: file._id,
        filename: file.filename,
        title: file.metadata.title,
        description: file.metadata.description,
        abstract: file.metadata.description, // For backward compatibility
        journal: file.metadata.journal,
        year: file.metadata.year,
        publisher: file.metadata.publisher || '',
        authors: file.metadata.authors || [],
        tags: file.metadata.tags || [],
        sdgs: file.metadata.sdgs || [],
        doi: file.metadata.doi,
        uploadDate: file.metadata.uploadDate,
        size: file.metadata.size,
        contentType: file.metadata.contentType,
        impact: file.metadata.impact || 0,
        clarity: file.metadata.clarity || 0,
        likes: file.metadata.likes || 0,
        dislikes: file.metadata.dislikes || 0,
        comments: file.metadata.comments || 0,
        isOwner: isOwner,
        isCoAuthor: isCoAuthor && !isOwner,
        approvalStatus: file.metadata.approvalStatus || 'approved', // Default to approved for backward compatibility
        approvedBy: file.metadata.approvedBy,
        approvalDate: file.metadata.approvalDate,
        rejectionReason: file.metadata.rejectionReason
      };
    });

    res.json(papers);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Download paper
router.get('/download/:fileId', requireAuth, async (req, res) => {
  try {
    const { fileId } = req.params;
    const authUserId = req.user.id;

    // Find the file
    const files = await gfs.find({ _id: new mongoose.Types.ObjectId(fileId) }).toArray();
    
    if (!files || files.length === 0) {
      return res.status(404).json({ message: 'File not found' });
    }

    const file = files[0];

    // Check if user has permission to download
    let hasPermission = false;
    
    if (authUserId) {
      // Get user role to check if admin or moderator
      const user = await User.findById(authUserId);
      
      if (user && ['admin', 'moderator'].includes(user.role)) {
        // Admin and moderators can download any paper
        hasPermission = true;
      } else if (file.metadata.userId === authUserId) {
        // Owner can download their own paper
        hasPermission = true;
      } else {
        // Check if user is a co-author
        const isCoAuthor = file.metadata.authors && 
                          file.metadata.authors.some(author => 
                            author.userId === authUserId
                          );
        if (isCoAuthor) {
          hasPermission = true;
        }
      }
    }

    if (!hasPermission) {
      await writeAudit(req, { action: 'paper.download', result: 'denied', targetType: 'Paper', targetId: fileId });
      return res.status(403).json({ message: 'Access denied. You do not have permission to download this paper.' });
    }
    await writeAudit(req, { action: 'paper.download', result: 'allowed', targetType: 'Paper', targetId: fileId });

    // Increment download count
    await mongoose.connection.db.collection('papers.files').updateOne(
      { _id: new mongoose.Types.ObjectId(fileId) },
      { $inc: { 'metadata.downloadCount': 1 } }
    );

    // Set response headers
    res.set({
      'Content-Type': file.metadata.contentType,
      'Content-Disposition': `attachment; filename="${file.filename}"`
    });

    // Create download stream
    const downloadStream = gfs.openDownloadStream(new mongoose.Types.ObjectId(fileId));
    downloadStream.on('error', (error) => {
      res.status(500).json({ message: 'Download failed', error: error.message });
    });

    const encMeta = file.metadata.fileEnc;
    if (encMeta) {
      const decipher = createDecryptStream(encMeta, 'FILE_ENCRYPTION_KEY');
      decipher.on('error', (error) => {
        res.status(500).json({ message: 'Download failed', error: error.message });
      });
      downloadStream.pipe(decipher).pipe(res);
    } else {
      // Backward compatible: legacy unencrypted files
      downloadStream.pipe(res);
    }

  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Bulk download papers - returns metadata for each file so frontend can download them
router.post('/bulk-download', requireAuth, async (req, res) => {
  try {
    const { fileIds } = req.body;
    const userId = req.user.id;

    if (!fileIds || !Array.isArray(fileIds) || fileIds.length === 0) {
      return res.status(400).json({ message: 'No file IDs provided' });
    }

    // Get user role for permission checking
    const user = await User.findById(userId);
    const isAdminOrModerator = user && ['admin', 'moderator'].includes(user.role);

    const downloadableFiles = [];
    const deniedFiles = [];

    // Check permissions for each file
    for (const fileId of fileIds) {
      try {
        const files = await gfs.find({ _id: new mongoose.Types.ObjectId(fileId) }).toArray();
        
        if (!files || files.length === 0) {
          deniedFiles.push({ fileId, reason: 'File not found' });
          continue;
        }

        const file = files[0];
        
        // Check permissions
        let hasPermission = false;
        
        if (isAdminOrModerator) {
          hasPermission = true;
        } else if (file.metadata.userId === userId) {
          hasPermission = true;
        } else {
          // Check if user is a co-author
          const isCoAuthor = file.metadata.authors && 
                            file.metadata.authors.some(author => 
                              author.userId === userId
                            );
          hasPermission = isCoAuthor;
        }

        if (hasPermission) {
          downloadableFiles.push({
            fileId: file._id,
            filename: file.filename,
            size: file.length,
            uploadDate: file.uploadDate,
            contentType: file.metadata.contentType
          });
        } else {
          deniedFiles.push({ fileId, reason: 'Access denied' });
        }
      } catch (error) {
        deniedFiles.push({ fileId, reason: error.message });
      }
    }

    res.json({
      downloadableFiles,
      deniedFiles,
      totalRequested: fileIds.length,
      totalAllowed: downloadableFiles.length,
      totalDenied: deniedFiles.length
    });

  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Preview paper (inline in browser) - view mode only, no download permission check
router.get('/preview/:fileId', requireAuth, async (req, res) => {
  try {
    const { fileId } = req.params;
    const userId = req.user.id;

    // Find the file
    const files = await gfs.find({ _id: new mongoose.Types.ObjectId(fileId) }).toArray();
    if (!files || files.length === 0) {
      return res.status(404).json({ message: 'File not found' });
    }
    const file = files[0];

    // Preview policy:
    // - Authenticated users can preview APPROVED papers from anyone (no ownership permission required).
    // - Non-approved papers are restricted to admin/moderator, owner, or co-author.
    const approvalStatus = file.metadata.approvalStatus || 'approved';

    let canPreview = approvalStatus === 'approved';

    if (!canPreview) {
      const user = await User.findById(userId);
      const isPrivileged = user && ['admin', 'moderator'].includes(user.role);
      const isOwner = file.metadata.userId === userId;
      const isCoAuthor = file.metadata.authors && file.metadata.authors.some((author) => author.userId === userId);
      canPreview = isPrivileged || isOwner || isCoAuthor;
    }

    if (!canPreview) {
      await writeAudit(req, { action: 'paper.preview', result: 'denied', targetType: 'Paper', targetId: fileId });
      // Match other access patterns: hide paper if it is not approved.
      return res.status(404).json({ message: 'Paper not found' });
    }

    await writeAudit(req, { action: 'paper.preview', result: 'allowed', targetType: 'Paper', targetId: fileId });

    // Increment download/preview count when paper is accessed
    await mongoose.connection.db.collection('papers.files').updateOne(
      { _id: new mongoose.Types.ObjectId(fileId) },
      { $inc: { 'metadata.downloadCount': 1 } }
    );

    res.set({
      'Content-Type': file.metadata.contentType,
      'Content-Disposition': `inline; filename="${file.filename}"`
    });

    const downloadStream = gfs.openDownloadStream(new mongoose.Types.ObjectId(fileId));
    downloadStream.on('error', (error) => {
      res.status(500).json({ message: 'Preview failed', error: error.message });
    });
    const encMeta = file.metadata.fileEnc;
    if (encMeta) {
      const decipher = createDecryptStream(encMeta, 'FILE_ENCRYPTION_KEY');
      decipher.on('error', (error) => {
        res.status(500).json({ message: 'Preview failed', error: error.message });
      });
      downloadStream.pipe(decipher).pipe(res);
    } else {
      downloadStream.pipe(res);
    }

  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Delete paper
router.delete('/:fileId', requireAuth, async (req, res) => {
  try {
    const { fileId } = req.params;
    const userId = req.user.id;

    // Find the file first to check ownership
    const files = await gfs.find({ _id: new mongoose.Types.ObjectId(fileId) }).toArray();
    
    if (!files || files.length === 0) {
      return res.status(404).json({ message: 'File not found' });
    }

    const file = files[0];

    // Check if user owns the file
    if (file.metadata.userId !== userId) {
      await writeAudit(req, { action: 'paper.delete', result: 'denied', targetType: 'Paper', targetId: fileId });
      return res.status(403).json({ message: 'Access denied' });
    }

    // Delete the file
    await gfs.delete(new mongoose.Types.ObjectId(fileId));
    
    res.json({ message: 'File deleted successfully' });
    await writeAudit(req, { action: 'paper.deleted', result: 'success', targetType: 'Paper', targetId: fileId });

  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Update paper metadata
router.put('/:fileId', requireAuth, async (req, res) => {
  try {
    const { fileId } = req.params;
    const { 
      title, 
      description, 
      abstract,
      journal, 
      year, 
      publisher, 
      authors, 
      tags, 
      keywords,
      sdgs, 
      doi,
      isPublished,
      references,
      conferenceProceeding
    } = req.body;
    const userId = req.user.id;

    // Find the file first to check ownership
    const files = await gfs.find({ _id: new mongoose.Types.ObjectId(fileId) }).toArray();
    
    if (!files || files.length === 0) {
      return res.status(404).json({ message: 'File not found' });
    }

    const file = files[0];

    // Check if user owns the file or is a co-author
    const isOwner = file.metadata.userId === userId;
    const isCoAuthor = file.metadata.authors && 
                      file.metadata.authors.some(author => 
                        author.userId === userId
                      );
    
    if (!isOwner && !isCoAuthor) {
      await writeAudit(req, { action: 'paper.update', result: 'denied', targetType: 'Paper', targetId: fileId });
      return res.status(403).json({ message: 'Access denied' });
    }

    // Use either tags or keywords, whichever is provided
    const updatedTags = tags || keywords || file.metadata.tags;

    // Update metadata in MongoDB directly
    await mongoose.connection.db.collection('papers.files').updateOne(
      { _id: new mongoose.Types.ObjectId(fileId) },
      { 
        $set: { 
          'metadata.title': title || file.metadata.title,
          'metadata.description': description || abstract || file.metadata.description,
          'metadata.journal': journal || file.metadata.journal,
          'metadata.year': year || file.metadata.year,
          'metadata.publisher': publisher || file.metadata.publisher,
          'metadata.authors': authors || file.metadata.authors,
          'metadata.tags': updatedTags,
          'metadata.sdgs': sdgs || file.metadata.sdgs,
          'metadata.doi': doi === '' ? '' : (doi || file.metadata.doi),
          'metadata.isPublished': isPublished !== undefined ? isPublished : file.metadata.isPublished,
          'metadata.references': references || file.metadata.references,
          'metadata.conferenceProceeding': conferenceProceeding !== undefined ? conferenceProceeding : file.metadata.conferenceProceeding
        } 
      }
    );
    
    res.json({ 
      message: 'File updated successfully',
      fileId: fileId
    });
    await writeAudit(req, { action: 'paper.updated', result: 'success', targetType: 'Paper', targetId: fileId });

  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Get all approved papers (public)
router.get('/public', async (req, res) => {
  try {
    const { search } = req.query;
    let query = { 'metadata.approvalStatus': 'approved' };
    
    if (search) {
      const searchRegex = new RegExp(search, 'i'); // Case-insensitive partial match
      query.$or = [
        { 'metadata.title': searchRegex },
        { 'metadata.description': searchRegex },
        { 'metadata.authors': searchRegex },
        { 'metadata.authors.name': searchRegex }
      ];
    }

    const files = await gfs.find(query).toArray();
    
    // Get user IDs to fetch department information
    const userIds = [...new Set(files.map(file => file.metadata.userId).filter(id => id))];
    const users = await User.find({ _id: { $in: userIds } }).select('_id department');
    const userDepartmentMap = {};
    users.forEach(user => {
      userDepartmentMap[user._id.toString()] = user.department;
    });

    const papers = files.map(file => ({
      id: file._id,
      title: file.metadata.title,
      journal: file.metadata.journal || 'Unknown Journal',
      year: file.metadata.year || new Date().getFullYear().toString(),
      publisher: file.metadata.publisher || '',
      doi: file.metadata.doi || 'DOI link',
      authors: file.metadata.authors || [],
      abstract: file.metadata.description || 'No abstract available.',
      tags: file.metadata.tags || [],
      sdgs: file.metadata.sdgs || [],
      impact: file.metadata.impact || (Math.random() * 2 + 3).toFixed(1), // Random rating 3-5
      clarity: file.metadata.clarity || (Math.random() * 2 + 3).toFixed(1), // Random rating 3-5
      likes: file.metadata.likes || 0,
      dislikes: file.metadata.dislikes || 0,
      comments: (file.metadata.paperComments || []).length,
      citationCount: file.metadata.citationCount || 0,
      downloadCount: file.metadata.downloadCount || 0,
      uploadDate: file.metadata.uploadDate,
      filename: file.filename,
      size: file.metadata.size,
      ownerDepartment: userDepartmentMap[file.metadata.userId] || 'Unknown'
    }));

    res.json(papers);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Get all papers (for admin/moderator)
router.get('/admin/all', requireAuth, requireRole('admin', 'moderator'), async (req, res) => {
  try {
    const { search } = req.query;
    let query = {};
    
    if (search) {
      const searchRegex = new RegExp(search, 'i'); // Case-insensitive partial match
      query = {
        $or: [
          { 'metadata.title': searchRegex },
          { 'metadata.description': searchRegex },
          { 'metadata.authors': searchRegex }, // if authors are array of strings
          { 'metadata.authors.name': searchRegex } // if authors are objects with name
        ]
      };
    }

    const files = await gfs.find(query).toArray();
    const papers = files.map(file => ({
      id: file._id,
      filename: file.filename,
      title: file.metadata.title,
      description: file.metadata.description,
      journal: file.metadata.journal,
      year: file.metadata.year,
      publisher: file.metadata.publisher || '',
      authors: file.metadata.authors || [],
      tags: file.metadata.tags || [],
      sdgs: file.metadata.sdgs || [],
      doi: file.metadata.doi,
      userId: file.metadata.userId,
      uploadDate: file.metadata.uploadDate,
      size: file.metadata.size,
      contentType: file.metadata.contentType,
      impact: file.metadata.impact || 0,
      clarity: file.metadata.clarity || 0,
      likes: file.metadata.likes || 0,
      dislikes: file.metadata.dislikes || 0,
      comments: file.metadata.comments || 0
    }));

    res.json(papers);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Get all users for co-author selection - MUST BE BEFORE /:paperId route
router.get('/get-users-for-author-selection', async (req, res) => {
  try {
    console.log('Fetching users for co-author selection...');
    
    // Find users with approved status using Mongoose model
    const users = await User.find(
      { status: 'approved' },
      '-password' // Exclude password using string syntax
    ).lean(); // Use lean() for better performance and to return plain objects
    
    console.log(`Successfully retrieved ${users.length} users`);
    
    res.json(users);
  } catch (error) {
    console.error('Error in get-users-for-author-selection:', error);
    console.error('Error stack:', error.stack);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Get single paper details
router.get('/:paperId', optionalAuth, async (req, res) => {
  try {
    const { paperId } = req.params;
    
    const files = await gfs.find({ _id: new mongoose.Types.ObjectId(paperId) }).toArray();
    
    if (!files || files.length === 0) {
      return res.status(404).json({ message: 'Paper not found' });
    }

    const file = files[0];

    const approvalStatus = file.metadata.approvalStatus || 'approved';
    if (approvalStatus !== 'approved') {
      const actorId = req.user?.id;
      const actorRole = req.user?.role;
      const isPrivileged = isPrivilegedRole(actorRole);
      const isOwner = actorId && file.metadata.userId === actorId;
      const isCoAuthor = actorId && file.metadata.authors &&
        file.metadata.authors.some(author => author.userId === actorId);
      if (!isPrivileged && !isOwner && !isCoAuthor) {
        return res.status(404).json({ message: 'Paper not found' });
      }
    }

    const paper = {
      id: file._id,
      filename: file.filename,
      title: file.metadata.title,
      description: file.metadata.description,
      journal: file.metadata.journal,
      year: file.metadata.year,
      publisher: file.metadata.publisher || '',
      authors: file.metadata.authors || [],
      tags: file.metadata.tags || [],
      sdgs: file.metadata.sdgs || [],
      doi: file.metadata.doi,
      userId: file.metadata.userId,
      uploadDate: file.metadata.uploadDate,
      size: file.metadata.size,
      contentType: file.metadata.contentType,
      impact: file.metadata.impact || 0,
      clarity: file.metadata.clarity || 0,
      likes: file.metadata.likes || 0,
      dislikes: file.metadata.dislikes || 0,
      userLikes: file.metadata.userLikes || [],
      userDislikes: file.metadata.userDislikes || [],
      comments: file.metadata.paperComments || [],
      approvalStatus: approvalStatus,
      approvedBy: file.metadata.approvedBy,
      approvalDate: file.metadata.approvalDate,
      rejectionReason: file.metadata.rejectionReason
    };

    res.json(paper);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Like a paper
router.post('/:paperId/like', requireAuth, async (req, res) => {
  try {
    const { paperId } = req.params;
    const userId = req.user.id;

    const files = await gfs.find({ _id: new mongoose.Types.ObjectId(paperId) }).toArray();
    
    if (!files || files.length === 0) {
      return res.status(404).json({ message: 'Paper not found' });
    }

    const file = files[0];
    const userLikes = file.metadata.userLikes || [];
    const userDislikes = file.metadata.userDislikes || [];
    
    // Check if user already liked
    if (userLikes.includes(userId)) {
      return res.status(400).json({ message: 'You have already liked this paper' });
    }    // Remove from dislikes if exists
    const updatedDislikes = userDislikes.filter(id => id !== userId);
    const updatedLikes = [...userLikes, userId];

    // Update the file metadata directly in the database
    await mongoose.connection.db.collection('papers.files').updateOne(
      { _id: new mongoose.Types.ObjectId(paperId) },
      { 
        $set: { 
          'metadata.userLikes': updatedLikes,
          'metadata.userDislikes': updatedDislikes,
          'metadata.likes': updatedLikes.length,
          'metadata.dislikes': updatedDislikes.length
        }
      }
    );

    res.json({ 
      message: 'Paper liked successfully',
      likes: updatedLikes.length,
      dislikes: updatedDislikes.length
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Dislike a paper
router.post('/:paperId/dislike', requireAuth, async (req, res) => {
  try {
    const { paperId } = req.params;
    const userId = req.user.id;

    const files = await gfs.find({ _id: new mongoose.Types.ObjectId(paperId) }).toArray();
    
    if (!files || files.length === 0) {
      return res.status(404).json({ message: 'Paper not found' });
    }

    const file = files[0];
    const userLikes = file.metadata.userLikes || [];
    const userDislikes = file.metadata.userDislikes || [];
    
    // Check if user already disliked
    if (userDislikes.includes(userId)) {
      return res.status(400).json({ message: 'You have already disliked this paper' });
    }    // Remove from likes if exists
    const updatedLikes = userLikes.filter(id => id !== userId);
    const updatedDislikes = [...userDislikes, userId];

    // Update the file metadata directly in the database
    await mongoose.connection.db.collection('papers.files').updateOne(
      { _id: new mongoose.Types.ObjectId(paperId) },
      { 
        $set: { 
          'metadata.userLikes': updatedLikes,
          'metadata.userDislikes': updatedDislikes,
          'metadata.likes': updatedLikes.length,
          'metadata.dislikes': updatedDislikes.length
        }
      }
    );

    res.json({ 
      message: 'Paper disliked successfully',
      likes: updatedLikes.length,
      dislikes: updatedDislikes.length
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Add a comment to a paper
router.post('/:paperId/comment', requireAuth, async (req, res) => {
  try {
    const { paperId } = req.params;
    const { content, parentCommentId } = req.body;
    const userId = req.user.id;
    const userEmail = req.userDoc?.email;
    
    if (!content) {
      return res.status(400).json({ message: 'Content is required' });
    }

    const files = await gfs.find({ _id: new mongoose.Types.ObjectId(paperId) }).toArray();
    
    if (!files || files.length === 0) {
      return res.status(404).json({ message: 'Paper not found' });
    }

    const file = files[0];
    const existingComments = file.metadata.paperComments || [];
    
    const newComment = {
      id: new mongoose.Types.ObjectId().toString(),
      userId,
      userEmail,
      content,
      timestamp: new Date(),
      parentCommentId: parentCommentId || null
    };    const updatedComments = [...existingComments, newComment];

    // Update the file metadata directly in the database
    await mongoose.connection.db.collection('papers.files').updateOne(
      { _id: new mongoose.Types.ObjectId(paperId) },
      { 
        $set: { 
          'metadata.paperComments': updatedComments,
          'metadata.comments': updatedComments.length
        }
      }
    );

    res.json({ 
      message: 'Comment added successfully',
      comment: newComment,
      totalComments: updatedComments.length
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Check download permission - simplified without paper request system
router.get('/:paperId/download-permission', requireAuth, async (req, res) => {
  try {
    const { paperId } = req.params;
    const userId = req.user.id;

    const files = await gfs.find({ _id: new mongoose.Types.ObjectId(paperId) }).toArray();
    
    if (!files || files.length === 0) {
      return res.status(404).json({ message: 'Paper not found' });
    }

    const file = files[0];
    
    // Check permissions
    let canDownload = false;
    let reason = '';

    // Get user details to check role
    const user = await User.findById(userId);
      
    if (!user) {
      reason = 'User not found';
    } else if (['admin', 'moderator'].includes(user.role)) {
      canDownload = true;
      reason = user.role === 'admin' ? 'Admin access' : 'Moderator access';
    } else if (file.metadata.userId === userId) {
      canDownload = true;
      reason = 'Paper owner access';
    } else {
      // Check if user is a co-author
      const isCoAuthor = file.metadata.authors && file.metadata.authors.some(author => author.userId === userId);
      if (isCoAuthor) {
        canDownload = true;
        reason = 'Co-author access';
      } else {
        reason = 'You do not have permission to download this paper. Only the paper owner, co-authors, admins, and moderators can download.';
      }
    }

    res.json({ 
      canDownload,
      reason,
      paperTitle: file.metadata.title
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Admin paper management routes

// Delete paper (admin/moderator access)
router.delete('/admin/papers/:paperId', requireAuth, requireRole('admin', 'moderator'), async (req, res) => {
  try {
    const { paperId } = req.params;

    // Find the file first to check if it exists
    const files = await gfs.find({ _id: new mongoose.Types.ObjectId(paperId) }).toArray();
    
    if (!files || files.length === 0) {
      return res.status(404).json({ message: 'Paper not found' });
    }

    // Delete the file from GridFS
    await gfs.delete(new mongoose.Types.ObjectId(paperId));

    res.json({ message: 'Paper deleted successfully' });
    await writeAudit(req, { action: 'paper.admin_deleted', result: 'success', targetType: 'Paper', targetId: paperId });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Update paper status/metadata (admin/moderator access)
router.put('/admin/papers/:paperId', requireAuth, requireRole('admin', 'moderator'), async (req, res) => {
  try {
    const { paperId } = req.params;
    const { title, description, journal, year, publisher, authors, tags, sdgs, doi } = req.body;

    // Find the file
    const files = await gfs.find({ _id: new mongoose.Types.ObjectId(paperId) }).toArray();
    
    if (!files || files.length === 0) {
      return res.status(404).json({ message: 'Paper not found' });
    }

    const file = files[0];

    // Update metadata
    const updatedMetadata = {
      ...file.metadata,
      title: title || file.metadata.title,
      description: description || file.metadata.description,
      journal: journal || file.metadata.journal,
      year: year || file.metadata.year,
      publisher: publisher || file.metadata.publisher,
      authors: authors || file.metadata.authors,
      tags: tags || file.metadata.tags,
      sdgs: sdgs || file.metadata.sdgs,
      doi: doi || file.metadata.doi,
      lastModified: new Date()
    };

    // Since GridFS doesn't support metadata updates directly, we need to use MongoDB operations
    await mongoose.connection.db.collection('papers.files').updateOne(
      { _id: new mongoose.Types.ObjectId(paperId) },
      { $set: { metadata: updatedMetadata } }
    );

    res.json({ message: 'Paper updated successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Track paper citation (increment citation count)
router.post('/track-citation/:paperId', async (req, res) => {
  try {
    const { paperId } = req.params;
    
    if (!mongoose.Types.ObjectId.isValid(paperId)) {
      return res.status(400).json({ message: 'Invalid paper ID' });
    }

    // Update citation count in papers.files collection
    const result = await mongoose.connection.db.collection('papers.files').updateOne(
      { _id: new mongoose.Types.ObjectId(paperId) },
      { $inc: { 'metadata.citationCount': 1 } }
    );

    if (result.matchedCount === 0) {
      return res.status(404).json({ message: 'Paper not found' });
    }

    res.json({ message: 'Citation tracked successfully' });
  } catch (error) {
    console.error('Error tracking citation:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Get paper statistics for admin dashboard
router.get('/admin/stats', requireAuth, requireRole('admin', 'moderator'), async (req, res) => {
  try {
    // Get all papers
    const papers = await mongoose.connection.db.collection('papers.files').find({}).toArray();
    
    let csCount = 0;
    let itCount = 0;
    let totalCitations = 0;
    let totalDownloads = 0;
    let totalSize = 0;
    const recentDate = new Date();
    recentDate.setDate(recentDate.getDate() - 30); // Last 30 days
    let recentPapers = [];
    
    // SDG Breakdown
    const sdgBreakdown = {};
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

    for (let i = 1; i <= 17; i++) {
      const sdgName = sdgOptions.find(s => s.id === i).name;
      sdgBreakdown[`${i}: ${sdgName}`] = 0;
    }

    for (const paper of papers) {
      totalSize += paper.metadata.size || 0;
      
      if (new Date(paper.metadata.uploadDate) >= recentDate) {
        recentPapers.push(paper);
      }

      // Get paper owner to determine department
      if (paper.metadata.userId) {
        const owner = await User.findById(paper.metadata.userId);
        if (owner) {
          if (owner.department === 'Computer Science') {
            csCount++;
          } else if (owner.department === 'Information Technology') {
            itCount++;
          }
        }
      }

      // Sum up citations and downloads
      totalCitations += paper.metadata.citationCount || 0;
      totalDownloads += paper.metadata.downloadCount || 0;
      
      // Count SDGs - handle both object format {id: X} and number format
      if (paper.metadata.sdgs && Array.isArray(paper.metadata.sdgs)) {
        paper.metadata.sdgs.forEach(sdg => {
          let sdgVal = typeof sdg === 'object' ? sdg.id : sdg;
          
          // If it's just a number or string number, convert to full name
          if (typeof sdgVal === 'number' || (typeof sdgVal === 'string' && /^\d+$/.test(sdgVal))) {
            const num = parseInt(sdgVal, 10);
            const sdgInfo = sdgOptions.find(s => s.id === num);
            if (sdgInfo) {
              sdgVal = `${num}: ${sdgInfo.name}`;
            }
          }
          
          if (sdgBreakdown[sdgVal] !== undefined) {
            sdgBreakdown[sdgVal]++;
          }
        });
      }
    }

    // Convert SDG breakdown to array format for easier display
    const sdgArray = Object.keys(sdgBreakdown).map(sdgName => ({
      id: sdgName,
      count: sdgBreakdown[sdgName]
    })).filter(item => item.count > 0);

    res.json({
      totalPapers: papers.length,
      computerSciencePapers: csCount,
      informationTechnologyPapers: itCount,
      totalCitations,
      totalDownloads,
      totalSize,
      sdgBreakdown: sdgArray,
      recentPapers: recentPapers.map(p => ({ id: p._id, title: p.metadata.title }))
    });
  } catch (error) {
    console.error('Error getting paper stats:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Get pending papers for admin/moderator approval
router.get('/admin/pending-approval', requireAuth, requireRole('admin', 'moderator'), async (req, res) => {
  try {
    const files = await gfs.find({ 'metadata.approvalStatus': 'pending' }).toArray();
    
    const papers = files.map(file => ({
      id: file._id,
      filename: file.filename,
      title: file.metadata.title,
      description: file.metadata.description,
      journal: file.metadata.journal,
      year: file.metadata.year,
      authors: file.metadata.authors || [],
      tags: file.metadata.tags || [],
      sdgs: file.metadata.sdgs || [],
      uploadDate: file.metadata.uploadDate,
      userId: file.metadata.userId,
      size: file.metadata.size
    }));

    res.json(papers);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Approve a paper (admin/moderator only)
router.put('/admin/papers/:paperId/approve', requireAuth, requireRole('admin', 'moderator'), async (req, res) => {
  try {
    const { paperId } = req.params;
    const { adminMessage } = req.body;
    const adminId = req.user.id;

    // Find the paper
    const files = await gfs.find({ _id: new mongoose.Types.ObjectId(paperId) }).toArray();
    if (!files || files.length === 0) {
      return res.status(404).json({ message: 'Paper not found' });
    }

    const file = files[0];

    // Update approval status
    await mongoose.connection.db.collection('papers.files').updateOne(
      { _id: new mongoose.Types.ObjectId(paperId) },
      { 
        $set: { 
          'metadata.approvalStatus': 'approved',
          'metadata.approvedBy': adminId,
          'metadata.approvalDate': new Date(),
          'metadata.rejectionReason': null
        }
      }
    );

    // Send email to paper owner
    try {
      const owner = await User.findById(file.metadata.userId);
      if (owner && owner.email) {
        const emailContent = `
Dear ${owner.firstName || 'User'},

Your paper "${file.metadata.title}" has been approved and is now visible in the research repository.

Paper Details:
- Title: ${file.metadata.title}
- Upload Date: ${file.metadata.uploadDate}

${adminMessage ? `Reviewer Message: ${adminMessage}` : ''}

Best regards,
CCS Research Repository Team
        `;
        
        await emailService.sendEmail(owner.email, 'Paper Approved', emailContent);
      }
    } catch (emailError) {
      console.error('Error sending approval email:', emailError);
    }

    res.json({ message: 'Paper approved successfully', paperId });
    await writeAudit(req, { action: 'paper.approved', result: 'success', targetType: 'Paper', targetId: paperId, details: { adminMessage } });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Reject a paper (admin/moderator only)
router.put('/admin/papers/:paperId/reject', requireAuth, requireRole('admin', 'moderator'), async (req, res) => {
  try {
    const { paperId } = req.params;
    const { reason } = req.body;
    const adminId = req.user.id;

    if (!reason) {
      return res.status(400).json({ message: 'Rejection reason is required' });
    }

    // Find the paper
    const files = await gfs.find({ _id: new mongoose.Types.ObjectId(paperId) }).toArray();
    if (!files || files.length === 0) {
      return res.status(404).json({ message: 'Paper not found' });
    }

    const file = files[0];

    // Update approval status
    await mongoose.connection.db.collection('papers.files').updateOne(
      { _id: new mongoose.Types.ObjectId(paperId) },
      { 
        $set: { 
          'metadata.approvalStatus': 'rejected',
          'metadata.approvedBy': adminId,
          'metadata.approvalDate': new Date(),
          'metadata.rejectionReason': reason
        }
      }
    );

    // Send email to paper owner
    try {
      const owner = await User.findById(file.metadata.userId);
      if (owner && owner.email) {
        const emailContent = `
Dear ${owner.firstName || 'User'},

Your paper "${file.metadata.title}" has been rejected.

Rejection Reason: ${reason}

You may modify your paper based on the feedback and resubmit it.

Best regards,
CCS Research Repository Team
        `;
        
        await emailService.sendEmail(owner.email, 'Paper Rejected', emailContent);
      }
    } catch (emailError) {
      console.error('Error sending rejection email:', emailError);
    }

    res.json({ message: 'Paper rejected successfully', paperId });
    await writeAudit(req, { action: 'paper.rejected', result: 'success', targetType: 'Paper', targetId: paperId, details: { reason } });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

module.exports = router;
