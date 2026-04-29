const pdfParse = require('pdf-parse');
const mammoth = require('mammoth');

const MIN_TEXT_LENGTH = 180;
const MIN_WORD_COUNT = 40;
const RESEARCH_TERMS = [
  'abstract', 'introduction', 'methodology', 'methods', 'results',
  'discussion', 'conclusion', 'references', 'related work',
  'literature review', 'experiment', 'analysis', 'dataset', 'hypothesis'
];
const ADMIN_TERMS = [
  'certificate', 'enrollment', 'enrolment', 'registrar', 'school year',
  'tuition', 'student id', 'admission', 'transcript', 'grades',
  'this is to certify', 'official copy', 'clearance'
];
const RESEARCH_METADATA_TERMS = [
  'thesis', 'research', 'capstone', 'dissertation', 'study', 'analysis', 'investigation'
];

const normalizeText = (value = '') => value.replace(/\s+/g, ' ').trim();
const countTermHits = (text, terms) => {
  const lower = (text || '').toLowerCase();
  return terms.reduce((total, term) => (lower.includes(term) ? total + 1 : total), 0);
};

const hasLikelyPdfPageObjects = (buffer) => {
  const header = buffer.subarray(0, Math.min(buffer.length, 200000)).toString('latin1');
  return /\/Type\s*\/Page\b/.test(header);
};

const hasPdfSignature = (buffer) => {
  if (buffer.length < 5) return false;
  return buffer.subarray(0, 5).toString('latin1') === '%PDF-';
};

const hasPdfEOFMarker = (buffer) => {
  const tail = buffer.subarray(Math.max(0, buffer.length - 4096)).toString('latin1');
  return tail.includes('%%EOF');
};

const hasOfficeZipSignature = (buffer) => {
  // DOCX files are zip containers and start with PK\x03\x04
  return buffer.length > 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4B &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04;
};

const hasNonZeroContent = (buffer) => {
  const checkLength = Math.min(buffer.length, 65536);
  for (let i = 0; i < checkLength; i += 1) {
    if (buffer[i] !== 0) {
      return true;
    }
  }
  return false;
};

const isWhitespaceOnlyContent = (buffer) => {
  const sample = buffer.subarray(0, Math.min(buffer.length, 8192)).toString('utf8');
  return sample.trim().length === 0;
};

const extractLikelyTextFromDocBinary = (buffer) => {
  const latinText = buffer.toString('latin1');
  const printableOnly = latinText.replace(/[^\x20-\x7E\r\n\t]/g, ' ');
  return normalizeText(printableOnly);
};

const extractTextByMimeType = async (buffer, mimetype) => {
  if (mimetype === 'application/pdf') {
    const parsed = await pdfParse(buffer);
    return normalizeText(parsed.text || '');
  }

  if (mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    const result = await mammoth.extractRawText({ buffer });
    return normalizeText(result.value || '');
  }

  if (mimetype === 'application/msword') {
    return extractLikelyTextFromDocBinary(buffer);
  }

  return '';
};

const hasResearchContext = (context = {}) => {
  const title = (context.title || '').toLowerCase();
  const description = (context.description || '').toLowerCase();
  const fileName = (context.filename || '').toLowerCase();
  const tags = Array.isArray(context.tags) ? context.tags.map((t) => String(t).toLowerCase()) : [];

  const joined = `${title} ${description} ${fileName} ${tags.join(' ')}`;
  const researchHits = countTermHits(joined, RESEARCH_TERMS);
  const researchMetaHits = countTermHits(joined, RESEARCH_METADATA_TERMS);
  const adminHits = countTermHits(joined, ADMIN_TERMS);

  const descriptionLongEnough = description.trim().length >= 80;
  const enoughTags = tags.length >= 1;
  const filenameLooksResearch = countTermHits(fileName, RESEARCH_METADATA_TERMS) > 0;

  return {
    valid: (researchHits >= 1 || researchMetaHits >= 1 || filenameLooksResearch) &&
      adminHits === 0 &&
      (descriptionLongEnough || enoughTags || filenameLooksResearch),
    researchHits,
    researchMetaHits,
    adminHits,
    descriptionLongEnough,
    enoughTags,
    filenameLooksResearch
  };
};

const validateResearchPaper = async (file, context = {}) => {
  if (!file || !file.buffer || !file.size) {
    return { valid: false, reason: 'Invalid file upload.' };
  }

  // Layer 1: Fast not-blank checks
  if (file.size < 1024) {
    return { valid: false, reason: 'File is too small to be a research paper.' };
  }
  if (!hasNonZeroContent(file.buffer) || isWhitespaceOnlyContent(file.buffer)) {
    return { valid: false, reason: 'File appears blank. Please upload a valid document.' };
  }

  let extractedText = '';
  let parserFailed = false;
  try {
    extractedText = await extractTextByMimeType(file.buffer, file.mimetype);
  } catch (error) {
    // Continue with binary/structure-based checks. Some valid/scanned docs fail text extraction.
    parserFailed = true;
  }

  const wordCount = extractedText.split(/\s+/).filter(Boolean).length;
  const researchHits = countTermHits(extractedText, RESEARCH_TERMS);
  const adminHits = countTermHits(extractedText, ADMIN_TERMS);

  if (adminHits >= 2 && researchHits < 2) {
    return {
      valid: false,
      reason: 'Document appears administrative (e.g., certificate/form), not a research paper.'
    };
  }

  // Layer 2: Content/keyword validation for machine-readable files
  if (extractedText.length >= MIN_TEXT_LENGTH && wordCount >= MIN_WORD_COUNT && researchHits >= 1) {
    return {
      valid: true,
      diagnostics: {
        extractedTextLength: extractedText.length,
        wordCount,
        researchHits,
        adminHits
      }
    };
  }

  // Some real research uploads are scanned PDFs or image-based exports with little extractable text.
  // Treat them as valid if the file has expected document structure and is not trivially small.
  // Layer 3: Structural fallback (for scanned PDFs / parser failures)
  const contextCheck = hasResearchContext({
    ...context,
    filename: context.filename || file.originalname
  });

  if (file.mimetype === 'application/pdf' && file.size >= 20 * 1024 && hasLikelyPdfPageObjects(file.buffer)) {
    if (!contextCheck.valid) {
      return {
        valid: false,
        reason: 'File lacks enough research indicators to verify it as a thesis/research paper.'
      };
    }
    return {
      valid: true,
      diagnostics: {
        extractedTextLength: extractedText.length,
        wordCount,
        fallback: 'pdf-structure-check',
        contextCheck
      }
    };
  }

  if (file.mimetype === 'application/pdf' &&
      file.size >= 20 * 1024 &&
      hasPdfSignature(file.buffer) &&
      hasPdfEOFMarker(file.buffer)) {
    if (!contextCheck.valid) {
      return {
        valid: false,
        reason: 'File lacks enough research indicators to verify it as a thesis/research paper.'
      };
    }
    return {
      valid: true,
      diagnostics: {
        extractedTextLength: extractedText.length,
        wordCount,
        fallback: 'pdf-signature-check',
        contextCheck
      }
    };
  }

  if (file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' &&
      file.size >= 20 * 1024 &&
      hasOfficeZipSignature(file.buffer)) {
    if (!contextCheck.valid) {
      return {
        valid: false,
        reason: 'File lacks enough research indicators to verify it as a thesis/research paper.'
      };
    }
    return {
      valid: true,
      diagnostics: {
        extractedTextLength: extractedText.length,
        wordCount,
        fallback: 'docx-structure-check',
        contextCheck
      }
    };
  }

  if (file.mimetype === 'application/msword' && file.size >= 20 * 1024 && hasNonZeroContent(file.buffer)) {
    if (!contextCheck.valid) {
      return {
        valid: false,
        reason: 'File lacks enough research indicators to verify it as a thesis/research paper.'
      };
    }
    return {
      valid: true,
      diagnostics: {
        extractedTextLength: extractedText.length,
        wordCount,
        fallback: 'doc-binary-check',
        contextCheck
      }
    };
  }

  if (!hasNonZeroContent(file.buffer) || file.size < 5 * 1024) {
    return {
      valid: false,
      reason: 'File appears blank or unreadable. Please upload a complete research document.'
    };
  }

  return {
    valid: false,
    reason: parserFailed
      ? 'Unable to parse document text and file structure looks invalid. Please re-export the file as PDF/DOCX and try again.'
      : 'File could not be validated as a readable research document.'
  };
};

module.exports = { validateResearchPaper };
