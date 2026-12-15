// Comprehensive real-MongoDB integration test for TaskFlow Pro backend
import http from 'node:http';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { initializeSockets } from '../src/sockets/index.js';
import { connectDB } from '../src/config/db.js';
import User from '../src/models/User.js';
import Project from '../src/models/Project.js';
import ProjectMember from '../src/models/ProjectMember.js';
import Sprint from '../src/models/Sprint.js';
import Issue from '../src/models/Issue.js';
import Comment from '../src/models/Comment.js';
import ActivityLog from '../src/models/ActivityLog.js';
import Notification from '../src/models/Notification.js';
import Invitation from '../src/models/Invitation.js';
import DocumentItem from '../src/models/DocumentItem.js';
import Goal from '../src/models/Goal.js';

const assert = (cond, msg) => {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
};

const RUN_ID = Date.now().toString(36);
const makeEmail = (name) => `${name}.${RUN_ID}@testrun.invalid`;

const run = async () => {
  const db = await connectDB();
  if (!db.connected) throw new Error(`MongoDB did not connect: ${db.error || db.status}`);

  const server = http.createServer(app);
  initializeSockets(server);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api`;

  const req = async (method, path, body = null, token = null) => {
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  };

  const createdUserIds = [];
  const createdProjectIds = [];

  try {
    // 1. Health check
    const health = await req('GET', '/health');
    assert(health.status === 200 && health.data.status === 'ok', 'Health check failed');
    assert(health.data.database.status === 'connected', 'MongoDB health not connected');
    console.log('✓ Health check passed');

    // 2. Register Alice immediately, then create Bob, Eve, and an outsider
    const aliceEmail = makeEmail('alice');
    const bobEmail = makeEmail('bob');
    const eveEmail = makeEmail('eve');
    const outsiderEmail = makeEmail('outsider');
    const frankEmail = makeEmail('frank');

    const registerA = await req('POST', '/auth/register', {
      name: 'Alice Test',
      email: aliceEmail,
      password: 'Password123!',
    });
    assert(registerA.status === 201 && registerA.data.token, 'Immediate registration failed');
    const tokenA = registerA.data.token;
    createdUserIds.push(registerA.data.user.id);

    const bobDoc = await User.create({
      name: 'Bob Test',
      email: bobEmail,
      password: 'Password123!',
    });
    createdUserIds.push(bobDoc._id);

    const eveDoc = await User.create({
      name: 'Eve Test',
      email: eveEmail,
      password: 'Password123!',
    });
    createdUserIds.push(eveDoc._id);

    const outsiderDoc = await User.create({
      name: 'Outsider Test',
      email: outsiderEmail,
      password: 'Password123!',
    });
    createdUserIds.push(outsiderDoc._id);

    const frankDoc = await User.create({
      name: 'Frank Test',
      email: frankEmail,
      password: 'Password123!',
    });
    createdUserIds.push(frankDoc._id);

    // Duplicate register returns 409
    const dupReg = await req('POST', '/auth/register', { name: 'Alice Test', email: aliceEmail, password: 'Password123!' });
    assert(dupReg.status === 409, 'Duplicate register must return 409');
    console.log('✓ Duplicate register correctly returns 409');
    console.log('✓ Registration immediately issues a JWT');

    // Login Bob & Eve
    const loginB = await req('POST', '/auth/login', { email: bobEmail, password: 'Password123!' });
    assert(loginB.status === 200 && loginB.data.token, 'Bob login failed');
    const tokenB = loginB.data.token;
    const bobId = loginB.data.user.id;

    const loginE = await req('POST', '/auth/login', { email: eveEmail, password: 'Password123!' });
    assert(loginE.status === 200 && loginE.data.token, 'Eve login failed');
    const tokenE = loginE.data.token;

    const loginOutsider = await req('POST', '/auth/login', {
      email: outsiderEmail,
      password: 'Password123!',
    });
    assert(loginOutsider.status === 200 && loginOutsider.data.token, 'Outsider login failed');
    const tokenOutsider = loginOutsider.data.token;

    const badLogin = await req('POST', '/auth/login', { email: aliceEmail, password: 'wrongpass' });
    assert(badLogin.status === 401, 'Bad login must return 401');
    console.log('✓ Login & invalid-password 401 verified');

    const profA = await req('GET', '/auth/profile', null, tokenA);
    assert(profA.status === 200 && profA.data.user.email === aliceEmail, 'Profile failed');

    const noToken = await req('GET', '/projects');
    assert(noToken.status === 401, 'Protected route must reject missing token');
    console.log('✓ Protected route rejects unauthenticated requests');

    // 3. Project CRUD
    const today = new Date().toISOString().slice(0, 10);
    const future = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    const projKey = `TI${RUN_ID.slice(-4).toUpperCase()}`;

    const createProj = await req('POST', '/projects', {
      name: 'Integration Test Project',
      key: projKey,
      description: 'Automated integration test project',
      type: 'Software Development',
      startDate: today,
      targetEndDate: future,
      priority: 'high',
      status: 'active',
    }, tokenA);
    assert(createProj.status === 201 && createProj.data.project._id, `Create project failed: ${JSON.stringify(createProj.data)}`);
    assert(createProj.data.project.myRole === 'project_lead', 'Creator must be project_lead');
    const projId = createProj.data.project._id;
    createdProjectIds.push(projId);
    console.log('✓ Project created');

    const eveList = await req('GET', '/projects', null, tokenE);
    assert(eveList.status === 200 && !eveList.data.projects.some((p) => p._id === projId), 'Eve must not see Alice project');
    console.log('✓ Project access isolation verified');

    // 4. Direct Add Member (registered user Bob)
    const missingUser = await req('POST', `/projects/${projId}/members`, { email: makeEmail('nobody'), role: 'developer' }, tokenA);
    assert(missingUser.status === 404, 'Unknown user direct add must return 404');

    const addBob = await req('POST', `/projects/${projId}/members`, { email: bobEmail, role: 'developer' }, tokenA);
    assert(addBob.status === 201 && addBob.data.member?.role === 'developer', `Direct add Bob failed: ${JSON.stringify(addBob.data)}`);
    console.log('✓ Direct add registered member succeeded');

    const members = await req('GET', `/projects/${projId}/members`, null, tokenA);
    assert(members.status === 200 && members.data.members.length === 2, 'Members list must show Alice & Bob');

    const bobAddsFrank = await req(
      'POST',
      `/projects/${projId}/members`,
      { email: frankEmail, role: 'tester' },
      tokenB
    );
    assert(
      bobAddsFrank.status === 201 && bobAddsFrank.data.member?.role === 'tester',
      'Developer must be able to add a standard member'
    );
    console.log('✓ Developer can add a standard project member');

    // 4b. Invitation acceptance does not require email verification
    const inviteToken = 'a'.repeat(64);
    await Invitation.create({
      project: projId,
      inviter: registerA.data.user.id,
      email: eveEmail,
      role: 'tester',
      tokenHash: crypto.createHash('sha256').update(inviteToken).digest('hex'),
      expiresAt: new Date(Date.now() + 24 * 3600_000),
      status: 'pending',
    });
    const verifyInvite = await req('POST', '/invitations/verify', { token: inviteToken });
    assert(verifyInvite.status === 200 && verifyInvite.data.valid, 'Invitation verification failed');
    const acceptInvite = await req('POST', '/invitations/accept', { token: inviteToken }, tokenE);
    assert(acceptInvite.status === 200 && acceptInvite.data.projectId === projId, 'Invitation acceptance failed');
    console.log('✓ Invitation acceptance adds a newly registered user without email verification');

    // 5. Issue CRUD + Work Tokens (subtasks)
    const iss1 = await req('POST', '/issues', {
      title: 'Implement Agile Board',
      description: 'Persist columns & drag-drop',
      type: 'story',
      priority: 'high',
      storyPoints: 5,
      assignee: bobId,
      projectId: projId,
    }, tokenA);
    assert(iss1.status === 201 && iss1.data.issue.issueKey, `Create issue failed: ${JSON.stringify(iss1.data)}`);
    const issId = iss1.data.issue._id;

    // Divide Story into 2 small work tokens
    const tokensRes = await req('POST', `/issues/${issId}/subtasks`, {
      tokens: [
        { title: 'Build column droppable UI', assignee: bobId, storyPoints: 2 },
        { title: 'Persist status endpoint', assignee: bobId, storyPoints: 2 },
      ],
    }, tokenA);
    assert(tokensRes.status === 201 && tokensRes.data.subtasks.length === 2, `Create work tokens failed: ${JSON.stringify(tokensRes.data)}`);
    const token1Id = tokensRes.data.subtasks[0]._id;
    console.log('✓ Story divided into 2 small work tokens');

    // Bob updates token status
    const bobStatus = await req('PATCH', `/issues/${token1Id}/status`, { status: 'done' }, tokenB);
    assert(bobStatus.status === 200 && bobStatus.data.issue.status === 'done', 'Bob status update failed');

    // An unrelated user cannot update issue
    const outsiderStatus = await req(
      'PATCH',
      `/issues/${token1Id}/status`,
      { status: 'todo' },
      tokenOutsider
    );
    assert(outsiderStatus.status === 403, 'Outsider must get 403');
    console.log('✓ Issue status & RBAC isolation verified');

    // 6. Sprint + Backlog flow
    const sprintRes = await req('POST', '/sprints', {
      name: `Sprint ${RUN_ID}`,
      startDate: today,
      endDate: future,
      goal: 'Ship Sprint 1',
      projectId: projId,
    }, tokenA);
    assert(sprintRes.status === 201, `Create sprint failed: ${JSON.stringify(sprintRes.data)}`);
    const sprintId = sprintRes.data.sprint._id;

    const moveRes = await req('POST', '/backlog/move', { issueId: issId, sprintId }, tokenA);
    assert(moveRes.status === 200 && moveRes.data.issue.sprint._id === sprintId, 'Move to sprint failed');

    const startSprintRes = await req('POST', `/sprints/${sprintId}/start`, {}, tokenA);
    assert(startSprintRes.status === 200 && startSprintRes.data.sprint.status === 'active', 'Start sprint failed');

    await req('PATCH', `/issues/${issId}/status`, { status: 'done' }, tokenB);
    const completeRes = await req('POST', `/sprints/${sprintId}/complete`, { moveIncompleteToBacklog: true }, tokenA);
    assert(completeRes.status === 200 && completeRes.data.summary.completedIssues === 1, 'Complete sprint failed');
    console.log('✓ Full Sprint lifecycle (create -> move -> start -> complete) passed');

    // 7. Comments + Mentions + Notifications + Activity + Analytics + Docs + Goals
    const commRes = await req('POST', `/comments/issue/${issId}`, { body: 'Awesome work @Bob!' }, tokenA);
    assert(commRes.status === 201 && commRes.data.comment.mentions.includes(bobId), 'Comment mention failed');

    const bobNotifs = await req('GET', '/notifications', null, tokenB);
    assert(bobNotifs.status === 200 && bobNotifs.data.unreadCount >= 1, 'Bob notifications missing');
    const markAll = await req('PATCH', '/notifications/mark-all-read', {}, tokenB);
    assert(markAll.status === 200 && markAll.data.unreadCount === 0, 'Mark all read failed');

    const actRes = await req('GET', `/activity/project/${projId}`, null, tokenA);
    assert(actRes.status === 200 && actRes.data.activities.length >= 4, 'Activity feed failed');

    const analytics = await req('GET', `/analytics/project/${projId}`, null, tokenA);
    assert(analytics.status === 200 && analytics.data.totalIssues === 3 && analytics.data.completedIssues === 2, `Analytics mismatch: ${JSON.stringify(analytics.data)}`);

    const docRes = await req('POST', '/documents', { title: 'Spec v1', category: 'spec', content: 'Notes', projectId: projId }, tokenA);
    assert(docRes.status === 201, 'Document create failed');

    const goalRes = await req('POST', '/goals', { title: 'Ship MVP', projectId: projId }, tokenA);
    assert(goalRes.status === 201, 'Goal create failed');

    console.log('\n✅ ALL INTEGRATION TESTS PASSED');
  } finally {
    if (createdProjectIds.length > 0) {
      await Promise.allSettled([
        Issue.deleteMany({ project: { $in: createdProjectIds } }),
        Sprint.deleteMany({ project: { $in: createdProjectIds } }),
        Comment.deleteMany({ project: { $in: createdProjectIds } }),
        ProjectMember.deleteMany({ project: { $in: createdProjectIds } }),
        ActivityLog.deleteMany({ project: { $in: createdProjectIds } }),
        Notification.deleteMany({ project: { $in: createdProjectIds } }),
        Invitation.deleteMany({ project: { $in: createdProjectIds } }),
        DocumentItem.deleteMany({ project: { $in: createdProjectIds } }),
        Goal.deleteMany({ project: { $in: createdProjectIds } }),
        Project.deleteMany({ _id: { $in: createdProjectIds } }),
      ]);
    }
    if (createdUserIds.length > 0) {
      await User.deleteMany({ _id: { $in: createdUserIds } });
    }
    server.close();
    await mongoose.disconnect();
  }
};

run().catch((err) => {
  console.error('❌ Integration test failed:', err);
  process.exit(1);
});
