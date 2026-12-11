const mongoose = require('mongoose');
const {
  RELEASE_TYPES,
  ENVIRONMENTS,
  MANUAL_STATUSES,
} = require('../models/Release');
const { parseGitHubUrl } = require('../services/githubScannerService');
const { ApiError } = require('../middleware/errorHandler');

/**
 * Validates that a route parameter is a valid MongoDB ObjectId.
 */
function validateObjectId(paramName = 'id') {
  return (req, res, next) => {
    const value = req.params[paramName];
    if (!mongoose.Types.ObjectId.isValid(value)) {
      return next(new ApiError(400, `Invalid ${paramName}: "${value}" is not a valid ID`));
    }
    return next();
  };
}

/**
 * Validates request body when creating and scanning a new release.
 */
function validateCreateRelease(req, res, next) {
  const { projectName, repoUrl, version, description, releaseType, environment } =
    req.body || {};

  const errors = [];

  if (!projectName || typeof projectName !== 'string' || !projectName.trim()) {
    errors.push('projectName is required');
  } else if (projectName.trim().length > 100) {
    errors.push('projectName must be 100 characters or fewer');
  }

  try {
    parseGitHubUrl(repoUrl);
  } catch (urlError) {
    errors.push(urlError.message);
  }

  if (!version || typeof version !== 'string' || !version.trim()) {
    errors.push('version is required');
  } else if (version.trim().length > 40) {
    errors.push('version must be 40 characters or fewer');
  }

  if (description !== undefined && typeof description !== 'string') {
    errors.push('description must be a string');
  } else if (typeof description === 'string' && description.trim().length > 1000) {
    errors.push('description must be 1000 characters or fewer');
  }

  if (!releaseType || !RELEASE_TYPES.includes(releaseType)) {
    errors.push(`releaseType must be one of: ${RELEASE_TYPES.join(', ')}`);
  }

  if (!environment || !ENVIRONMENTS.includes(environment)) {
    errors.push(`environment must be one of: ${ENVIRONMENTS.join(', ')}`);
  }

  if (errors.length > 0) {
    return next(new ApiError(400, 'Invalid release input', errors));
  }

  return next();
}

/**
 * Validates request body when editing an unapproved release's metadata.
 */
function validateUpdateRelease(req, res, next) {
  const allowedFields = [
    'projectName',
    'repoUrl',
    'version',
    'description',
    'releaseType',
    'environment',
  ];
  const body = req.body || {};
  const providedKeys = Object.keys(body);

  if (providedKeys.length === 0) {
    return next(new ApiError(400, 'Provide at least one field to update'));
  }

  const forbiddenFields = providedKeys.filter((k) => !allowedFields.includes(k));
  if (forbiddenFields.length > 0) {
    return next(
      new ApiError(400, `Cannot directly modify fields: ${forbiddenFields.join(', ')}`)
    );
  }

  const errors = [];

  if (body.projectName !== undefined) {
    if (typeof body.projectName !== 'string' || !body.projectName.trim()) {
      errors.push('projectName must be a non-empty string');
    } else if (body.projectName.trim().length > 100) {
      errors.push('projectName must be 100 characters or fewer');
    }
  }

  if (body.repoUrl !== undefined) {
    try {
      parseGitHubUrl(body.repoUrl);
    } catch (urlError) {
      errors.push(urlError.message);
    }
  }

  if (body.version !== undefined) {
    if (typeof body.version !== 'string' || !body.version.trim()) {
      errors.push('version must be a non-empty string');
    } else if (body.version.trim().length > 40) {
      errors.push('version must be 40 characters or fewer');
    }
  }

  if (body.description !== undefined) {
    if (typeof body.description !== 'string') {
      errors.push('description must be a string');
    } else if (body.description.trim().length > 1000) {
      errors.push('description must be 1000 characters or fewer');
    }
  }

  if (body.releaseType !== undefined && !RELEASE_TYPES.includes(body.releaseType)) {
    errors.push(`releaseType must be one of: ${RELEASE_TYPES.join(', ')}`);
  }

  if (body.environment !== undefined && !ENVIRONMENTS.includes(body.environment)) {
    errors.push(`environment must be one of: ${ENVIRONMENTS.join(', ')}`);
  }

  if (errors.length > 0) {
    return next(new ApiError(400, 'Invalid update payload', errors));
  }

  return next();
}

/**
 * Validates manual check verification update (status and/or verification notes).
 */
function validateManualCheckUpdate(req, res, next) {
  const { status, notes } = req.body || {};

  if (status === undefined && notes === undefined) {
    return next(new ApiError(400, 'Provide status or notes to update'));
  }

  if (status !== undefined && !MANUAL_STATUSES.includes(status)) {
    return next(
      new ApiError(
        400,
        `Invalid manual check status. Must be one of: ${MANUAL_STATUSES.join(', ')}`
      )
    );
  }

  if (notes !== undefined && typeof notes !== 'string') {
    return next(new ApiError(400, 'notes must be a string'));
  }

  if (typeof notes === 'string' && notes.trim().length > 500) {
    return next(new ApiError(400, 'notes must be 500 characters or fewer'));
  }

  return next();
}

module.exports = {
  validateObjectId,
  validateCreateRelease,
  validateUpdateRelease,
  validateManualCheckUpdate,
};
