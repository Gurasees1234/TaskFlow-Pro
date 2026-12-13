import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, Bell, Briefcase, Lock, Palette, ShieldCheck, Trash2, User } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useWorkspace } from '../hooks/useWorkspace';
import { useTheme } from '../hooks/useTheme';
import { authService } from '../services/authService';
import { projectService } from '../services/projectService';
import { PageHeader } from '../components/common/PageHeader';
import { GlassPanel } from '../components/ui/GlassPanel';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { ConfirmModal } from '../components/common/ConfirmModal';
import modalStyles from '../components/dashboard/ModalOverlay.module.css';
import pageStyles from './WorkspacePages.module.css';

export const SettingsPage = () => {
  const { projectId: routeProjectId } = useParams();
  const navigate = useNavigate();
  const { user, setUser, logout } = useAuth();
  const { currentProject, members, activeRole, selectProject, refreshWorkspaceMeta } = useWorkspace();
  const { theme, toggleTheme } = useTheme();
  const projectId = routeProjectId || currentProject?._id || '';
  const canManageProject = ['project_lead', 'project_manager'].includes(activeRole);
  const isProjectLead = activeRole === 'project_lead';

  // Profile state
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [title, setTitle] = useState(user?.title || '');

  // Notification preferences
  const [prefs, setPrefs] = useState({
    assignments: true,
    mentions: true,
    comments: true,
    statusChanges: true,
    sprintEvents: true,
    invitations: true,
    ...(user?.notificationPreferences || {}),
  });

  // Password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Project state
  const [projName, setProjName] = useState('');
  const [projKey, setProjKey] = useState('');
  const [projDesc, setProjDesc] = useState('');
  const [projStatus, setProjStatus] = useState('active');
  const [projPriority, setProjPriority] = useState('medium');
  const [projStart, setProjStart] = useState('');
  const [projEnd, setProjEnd] = useState('');
  const [newLeadId, setNewLeadId] = useState('');
  const [confirmDeleteProj, setConfirmDeleteProj] = useState(false);

  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user) {
      setName(user.name || '');
      setEmail(user.email || '');
      setTitle(user.title || '');
      setPrefs((prev) => ({ ...prev, ...(user.notificationPreferences || {}) }));
    }
  }, [user]);

  useEffect(() => {
    if (!projectId) return;
    projectService.getById(projectId).then((p) => {
      setProjName(p.name || '');
      setProjKey(p.key || '');
      setProjDesc(p.description || '');
      setProjStatus(p.status || 'active');
      setProjPriority(p.priority || 'medium');
      setProjStart(p.startDate ? p.startDate.slice(0, 10) : '');
      setProjEnd(p.targetEndDate ? p.targetEndDate.slice(0, 10) : '');
    }).catch(() => {});
  }, [projectId]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      const updated = await authService.updateProfile({
        name: name.trim(),
        email: email.trim(),
        title: title.trim(),
        notificationPreferences: prefs,
      });
      setUser(updated);
      setStatusMsg('Profile & notification preferences updated.');
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setStatusMsg('');
    setErrorMsg('');
    if (newPassword.length < 6) {
      setErrorMsg('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('New password and confirmation do not match.');
      return;
    }
    setSaving(true);
    try {
      await authService.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setStatusMsg('Password updated successfully.');
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProject = async (e) => {
    e.preventDefault();
    if (!projectId) return;
    setSaving(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      await projectService.update(projectId, {
        name: projName.trim(),
        key: isProjectLead ? projKey.trim().toUpperCase() : undefined,
        description: projDesc.trim(),
        status: projStatus,
        priority: projPriority,
        startDate: projStart || undefined,
        targetEndDate: projEnd || undefined,
      });
      await refreshWorkspaceMeta(projectId);
      setStatusMsg('Project settings updated.');
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleTransferLead = async () => {
    if (!projectId || !newLeadId) return;
    setSaving(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      await projectService.transferLeadership(projectId, newLeadId);
      setNewLeadId('');
      await refreshWorkspaceMeta(projectId);
      setStatusMsg('Project leadership transferred.');
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProject = async () => {
    if (!projectId) return;
    setSaving(true);
    setErrorMsg('');
    try {
      await projectService.remove(projectId);
      setConfirmDeleteProj(false);
      selectProject('');
      await refreshWorkspaceMeta('');
      navigate('/projects', { replace: true });
    } catch (err) {
      setErrorMsg(err.message);
      setConfirmDeleteProj(false);
    } finally {
      setSaving(false);
    }
  };

  const otherMembers = members.filter((m) => m.user?._id !== (user?.id || user?._id));

  return (
    <div className={pageStyles.page}>
      <PageHeader
        eyebrow={currentProject ? `${currentProject.key} · Settings` : 'Manage'}
        title="Settings"
        subtitle="Manage project configuration, security credentials, notification preferences, and appearance."
      />

      {errorMsg && <div className={pageStyles.bannerError}>{errorMsg}</div>}
      {statusMsg && <div className={pageStyles.bannerSuccess}>{statusMsg}</div>}

      <div className={pageStyles.grid2}>
        {projectId && (
          <GlassPanel padding="md">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Briefcase size={16} />
                <h2 style={{ fontSize: 'var(--text-base)', fontWeight: 600 }}>Project Settings</h2>
              </div>
              <Badge variant="outline" mono>{activeRole.replace('_', ' ')}</Badge>
            </div>
            <form onSubmit={handleSaveProject} className={modalStyles.form}>
              <div className={modalStyles.fieldRow}>
                <div className={modalStyles.field}>
                  <label className={modalStyles.label}>Project Name</label>
                  <input className={modalStyles.input} value={projName} onChange={(e) => setProjName(e.target.value)} disabled={!canManageProject} />
                </div>
                <div className={modalStyles.field}>
                  <label className={modalStyles.label}>Key</label>
                  <input className={modalStyles.input} value={projKey} maxLength={10} onChange={(e) => setProjKey(e.target.value.toUpperCase())} disabled={!isProjectLead} />
                </div>
              </div>
              <div className={modalStyles.field}>
                <label className={modalStyles.label}>Description</label>
                <textarea className={modalStyles.textarea} value={projDesc} onChange={(e) => setProjDesc(e.target.value)} disabled={!canManageProject} />
              </div>
              <div className={modalStyles.fieldRow}>
                <div className={modalStyles.field}>
                  <label className={modalStyles.label}>Status</label>
                  <select className={modalStyles.select} value={projStatus} onChange={(e) => setProjStatus(e.target.value)} disabled={!canManageProject}>
                    <option value="planning">Planning</option>
                    <option value="active">Active</option>
                    <option value="on_hold">On Hold</option>
                    <option value="completed">Completed</option>
                    {isProjectLead && <option value="archived">Archived</option>}
                  </select>
                </div>
                <div className={modalStyles.field}>
                  <label className={modalStyles.label}>Priority</label>
                  <select className={modalStyles.select} value={projPriority} onChange={(e) => setProjPriority(e.target.value)} disabled={!canManageProject}>
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="critical">Critical</option>
                  </select>
                </div>
              </div>
              <div className={modalStyles.fieldRow}>
                <div className={modalStyles.field}>
                  <label className={modalStyles.label}>Start Date</label>
                  <input type="date" className={modalStyles.input} value={projStart} onChange={(e) => setProjStart(e.target.value)} disabled={!canManageProject} />
                </div>
                <div className={modalStyles.field}>
                  <label className={modalStyles.label}>Target End Date</label>
                  <input type="date" className={modalStyles.input} value={projEnd} onChange={(e) => setProjEnd(e.target.value)} disabled={!canManageProject} />
                </div>
              </div>
              {!canManageProject && (
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  Only Project Leads and Project Managers can modify project configuration.
                </span>
              )}
              <div className={modalStyles.actions}>
                <Button type="submit" variant="primary" disabled={!canManageProject || saving}>
                  Save Project
                </Button>
              </div>
            </form>
          </GlassPanel>
        )}

        {projectId && isProjectLead && (
          <GlassPanel padding="md">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
              <AlertTriangle size={16} />
              <h2 style={{ fontSize: 'var(--text-base)', fontWeight: 600 }}>Leadership & Danger Zone</h2>
            </div>
            <div className={modalStyles.form}>
              <div className={modalStyles.field}>
                <label className={modalStyles.label}>Transfer Project Leadership</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <select className={modalStyles.select} value={newLeadId} onChange={(e) => setNewLeadId(e.target.value)}>
                    <option value="">Select team member...</option>
                    {otherMembers.map((m) => (
                      <option key={m.user._id} value={m.user._id}>{m.user.name} ({m.role.replace('_', ' ')})</option>
                    ))}
                  </select>
                  <Button type="button" variant="secondary" disabled={!newLeadId || saving} onClick={handleTransferLead}>
                    Transfer
                  </Button>
                </div>
              </div>

              <div style={{ paddingTop: 14, borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <div>
                  <strong style={{ fontSize: 'var(--text-sm)' }}>Delete Project Permanently</strong>
                  <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>Removes all issues, sprints, comments, and attachments in this project.</p>
                </div>
                <Button type="button" variant="secondary" icon={Trash2} onClick={() => setConfirmDeleteProj(true)} disabled={saving}>
                  Delete Project
                </Button>
              </div>
            </div>
          </GlassPanel>
        )}

        <GlassPanel padding="md">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
            <User size={16} />
            <h2 style={{ fontSize: 'var(--text-base)', fontWeight: 600 }}>Profile Settings</h2>
          </div>
          <form onSubmit={handleSaveProfile} className={modalStyles.form}>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Full Name</label>
              <input className={modalStyles.input} value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Email Address</label>
              <input type="email" className={modalStyles.input} value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Job Title</label>
              <input className={modalStyles.input} value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div className={modalStyles.actions}>
              <Button type="submit" variant="primary" disabled={saving}>
                Save Profile
              </Button>
            </div>
          </form>
        </GlassPanel>

        <GlassPanel padding="md">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
            <Lock size={16} />
            <h2 style={{ fontSize: 'var(--text-base)', fontWeight: 600 }}>Change Password</h2>
          </div>
          <form onSubmit={handleChangePassword} className={modalStyles.form}>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Current Password</label>
              <input type="password" className={modalStyles.input} value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required />
            </div>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>New Password</label>
              <input type="password" className={modalStyles.input} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
            </div>
            <div className={modalStyles.field}>
              <label className={modalStyles.label}>Confirm New Password</label>
              <input type="password" className={modalStyles.input} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required />
            </div>
            <div className={modalStyles.actions}>
              <Button type="submit" variant="secondary" disabled={saving}>
                Update Password
              </Button>
            </div>
          </form>
        </GlassPanel>

        <GlassPanel padding="md">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <Bell size={16} />
            <h2 style={{ fontSize: 'var(--text-base)', fontWeight: 600 }}>Notification Preferences</h2>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            {[
              ['assignments', 'Task assignments'],
              ['mentions', '@Mentions'],
              ['comments', 'Issue comments'],
              ['statusChanges', 'Status transitions'],
              ['sprintEvents', 'Sprint milestones'],
              ['invitations', 'Project invites'],
            ].map(([key, label]) => (
              <label key={key} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={Boolean(prefs[key])}
                  onChange={(e) => setPrefs((prev) => ({ ...prev, [key]: e.target.checked }))}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
          <div className={modalStyles.actions} style={{ marginTop: 12 }}>
            <Button size="sm" variant="secondary" onClick={handleSaveProfile} disabled={saving}>
              Save Preferences
            </Button>
          </div>
        </GlassPanel>

        <GlassPanel padding="md">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Palette size={16} />
              <h2 style={{ fontSize: 'var(--text-base)', fontWeight: 600 }}>Theme & Security</h2>
            </div>
            <Badge variant="neutral" mono>{theme.toUpperCase()} GLASS</Badge>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-secondary)' }}>
              <ShieldCheck size={14} /> JWT session active for {user?.email}
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <Button size="sm" variant="secondary" onClick={toggleTheme}>
                Switch to {theme === 'dark' ? 'Light' : 'Dark'}
              </Button>
              <Button size="sm" variant="ghost" onClick={logout}>
                Sign Out
              </Button>
            </div>
          </div>
        </GlassPanel>
      </div>

      {confirmDeleteProj && (
        <ConfirmModal
          title="Delete Project Permanently"
          message={`Delete "${projName}" (${projKey}) and all its issues, sprints, comments, and attachments? This cannot be undone.`}
          confirmLabel="Delete Project"
          loading={saving}
          onConfirm={handleDeleteProject}
          onClose={() => setConfirmDeleteProj(false)}
        />
      )}
    </div>
  );
};
