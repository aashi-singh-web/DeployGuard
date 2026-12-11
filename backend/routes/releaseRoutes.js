const express = require('express');
const {
  getDashboardStats,
  previewChecklistTemplate,
  listReleases,
  getReleaseById,
  createRelease,
  rescanReleaseRepository,
  updateRelease,
  deleteRelease,
  updateManualCheck,
  approveRelease,
} = require('../controllers/releaseController');
const {
  validateObjectId,
  validateCreateRelease,
  validateUpdateRelease,
  validateManualCheckUpdate,
} = require('../middleware/validateRelease');

const router = express.Router();

// Static routes must precede parameterized :id routes
router.get('/stats', getDashboardStats);
router.get('/templates/preview', previewChecklistTemplate);

// Collection routes
router.get('/', listReleases);
router.post('/', validateCreateRelease, createRelease);

// Individual release routes
router.get('/:id', validateObjectId('id'), getReleaseById);
router.put('/:id', validateObjectId('id'), validateUpdateRelease, updateRelease);
router.delete('/:id', validateObjectId('id'), deleteRelease);

// Repository rescan, manual verification, and approval routes
router.post('/:id/rescan', validateObjectId('id'), rescanReleaseRepository);
router.patch(
  '/:id/manual/:itemId',
  validateObjectId('id'),
  validateObjectId('itemId'),
  validateManualCheckUpdate,
  updateManualCheck
);
router.post('/:id/approve', validateObjectId('id'), approveRelease);

module.exports = router;
