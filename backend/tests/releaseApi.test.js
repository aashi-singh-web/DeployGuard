require('dotenv').config();

const { after, before, beforeEach, describe, it } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

const app = require('../app');
const { connectDatabase, disconnectDatabase } = require('../config/db');
const { Release } = require('../models/Release');

function buildTestDatabaseUri(baseUri) {
  if (!baseUri) return null;
  if (baseUri.includes('/deployguard')) {
    return baseUri.replace('/deployguard', '/deployguard_test');
  }
  if (baseUri.includes('/releaseguard')) {
    return baseUri.replace('/releaseguard', '/deployguard_test');
  }
  if (baseUri.includes('?')) {
    return baseUri.replace('?', '/deployguard_test?');
  }
  return `${baseUri.replace(/\/$/, '')}/deployguard_test`;
}

describe('DeployGuard REST API, GitHub Scan & MongoDB Persistence', () => {
  before(async () => {
    const testUri =
      process.env.TEST_MONGODB_URI || buildTestDatabaseUri(process.env.MONGODB_URI);
    await connectDatabase(testUri);
  });

  beforeEach(async () => {
    await Release.deleteMany({});
  });

  after(async () => {
    await Release.deleteMany({});
    await disconnectDatabase();
  });

  it('responds 200 OK on /api/health and returns template preview', async () => {
    const health = await request(app).get('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.body.service, 'DeployGuard API');

    const preview = await request(app).get(
      '/api/releases/templates/preview?releaseType=Database+Migration&environment=Production'
    );
    assert.equal(preview.status, 200);
    assert.equal(preview.body.data.automatedChecks.length, 5);
    assert.ok(
      preview.body.data.manualChecks.some((c) => c.key === 'database_backup_verified')
    );
    assert.ok(
      preview.body.data.manualChecks.some((c) => c.key === 'production_env_config_verified')
    );
  });

  it('rejects invalid GitHub URLs, invalid release fields, and malformed IDs with HTTP 400', async () => {
    const badUrl = await request(app).post('/api/releases').send({
      projectName: 'Demo',
      repoUrl: 'https://gitlab.com/user/repo',
      version: 'v1.0.0',
      releaseType: 'Feature Release',
      environment: 'Staging',
    });
    assert.equal(badUrl.status, 400);
    assert.equal(badUrl.body.success, false);

    const badId = await request(app).get('/api/releases/not-an-id');
    assert.equal(badId.status, 400);
  });

  it('performs real GitHub scan, updates manual verification & notes, resets manual checks on commit change, approves GO release, and enforces read-only lock', async () => {
    // 1. Real scan against public GitHub repository
    const createRes = await request(app).post('/api/releases').send({
      projectName: 'Express Server',
      repoUrl: 'https://github.com/expressjs/express',
      version: 'v5.0.0-verify',
      description: 'Integration test verifying real GitHub inspection',
      releaseType: 'Feature Release',
      environment: 'Production',
    });

    assert.equal(createRes.status, 201);
    const created = createRes.body.data;
    assert.equal(created.repoOwner, 'expressjs');
    assert.equal(created.repoName, 'express');
    assert.equal(created.scanStatus, 'Success');
    assert.ok(created.commitSha && created.commitSha.length >= 7);
    assert.ok(created.scannedAt);
    assert.equal(created.automatedChecks.length, 5);
    assert.equal(created.automatedChecks[0].status, 'Passed'); // Repository accessibility
    assert.equal(created.automatedChecks[1].status, 'Passed'); // README.md exists
    assert.equal(created.decision, 'NO-GO');

    // 2. Blocked NO-GO release cannot be approved
    const blockedApprove = await request(app).post(`/api/releases/${created._id}/approve`);
    assert.equal(blockedApprove.status, 409);

    // 3. Mark all manual checks Passed with verification notes
    let latest = created;
    for (const check of created.manualChecks) {
      const noteText =
        check.key === 'unit_tests_passed' ? 'All 24 test cases passed.' : 'Verified.';
      const patchRes = await request(app)
        .patch(`/api/releases/${created._id}/manual/${check._id}`)
        .send({ status: 'Passed', notes: noteText });
      assert.equal(patchRes.status, 200);
      latest = patchRes.body.data;
    }

    assert.equal(latest.decision, 'GO');
    assert.equal(latest.riskLevel, 'Low');
    assert.ok(latest.readinessScore >= 80);
    assert.equal(latest.assessment.canApprove, true);
    assert.ok(
      latest.manualChecks.some((c) => c.notes === 'All 24 test cases passed.')
    );

    // 4. Simulate a different prior commit SHA in MongoDB and trigger Rescan Repository
    await Release.findByIdAndUpdate(created._id, { commitSha: '0000000000000000000000' });
    const rescanRes = await request(app).post(`/api/releases/${created._id}/rescan`);
    assert.equal(rescanRes.status, 200);
    assert.equal(rescanRes.body.manualChecksReset, true);
    assert.equal(rescanRes.body.data.commitSha, created.commitSha);
    assert.equal(rescanRes.body.data.decision, 'NO-GO');
    assert.ok(rescanRes.body.data.manualChecks.every((c) => c.status === 'Pending'));

    // 5. Re-verify manual checks and approve release
    for (const check of rescanRes.body.data.manualChecks) {
      const patchRes = await request(app)
        .patch(`/api/releases/${created._id}/manual/${check._id}`)
        .send({ status: 'Passed' });
      assert.equal(patchRes.status, 200);
      latest = patchRes.body.data;
    }

    const approveRes = await request(app).post(`/api/releases/${created._id}/approve`);
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.body.data.approved, true);
    assert.ok(approveRes.body.data.approvedAt);

    // 6. Verify approved release is read-only
    const editLocked = await request(app)
      .put(`/api/releases/${created._id}`)
      .send({ projectName: 'Modified' });
    assert.equal(editLocked.status, 409);

    const rescanLocked = await request(app).post(`/api/releases/${created._id}/rescan`);
    assert.equal(rescanLocked.status, 409);

    const manualLocked = await request(app)
      .patch(`/api/releases/${created._id}/manual/${created.manualChecks[0]._id}`)
      .send({ status: 'Failed' });
    assert.equal(manualLocked.status, 409);

    const deleteLocked = await request(app).delete(`/api/releases/${created._id}`);
    assert.equal(deleteLocked.status, 409);
  });

  it('handles inaccessible GitHub repositories, unapproved edit/delete, and dashboard stats', async () => {
    const missingRepoRes = await request(app).post('/api/releases').send({
      projectName: 'Missing Repo Test',
      repoUrl: 'https://github.com/deployguard-nonexistent-owner-999/missing-repo-999',
      version: 'v0.1.0',
      releaseType: 'Bug Fix',
      environment: 'Staging',
    });

    assert.equal(missingRepoRes.status, 201);
    assert.equal(missingRepoRes.body.data.scanStatus, 'Failed');
    assert.equal(missingRepoRes.body.data.decision, 'NO-GO');
    assert.equal(missingRepoRes.body.data.automatedChecks[0].status, 'Failed');
    assert.equal(missingRepoRes.body.data.automatedChecks[1].status, 'Unavailable');

    const id = missingRepoRes.body.data._id;

    // Dashboard stats reflect the blocked release
    const statsRes = await request(app).get('/api/releases/stats');
    assert.equal(statsRes.status, 200);
    assert.equal(statsRes.body.data.totalReleases, 1);
    assert.equal(statsRes.body.data.blockedReleases, 1);

    // Search & filter
    const listRes = await request(app).get('/api/releases?search=Missing&decision=NO-GO');
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.count, 1);

    // Edit unapproved release metadata
    const editRes = await request(app).put(`/api/releases/${id}`).send({
      projectName: 'Updated Missing Repo',
    });
    assert.equal(editRes.status, 200);
    assert.equal(editRes.body.data.projectName, 'Updated Missing Repo');

    // Delete unapproved release
    const delRes = await request(app).delete(`/api/releases/${id}`);
    assert.equal(delRes.status, 200);

    const notFound = await request(app).get(`/api/releases/${id}`);
    assert.equal(notFound.status, 404);
  });
});
