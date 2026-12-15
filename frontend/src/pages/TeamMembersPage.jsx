import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Activity,
  Briefcase,
  Mail,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import { useWorkspace } from '../hooks/useWorkspace';
import { useAuth } from '../hooks/useAuth';
import { projectService } from '../services/projectService';
import { invitationService } from '../services/invitationService';
import { getSocket } from '../services/socketService';
import { PageHeader } from '../components/common/PageHeader';
import { GlassPanel } from '../components/ui/GlassPanel';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { EmptyState, LoadingState } from '../components/common/StateViews';
import { ConfirmModal } from '../components/common/ConfirmModal';
import modalStyles from '../components/dashboard/ModalOverlay.module.css';
import pageStyles from './WorkspacePages.module.css';

const ROLE_LABELS = {
  project_lead: 'Project Lead',
  project_manager: 'Project Manager',
  developer: 'Developer',
  tester: 'Tester / QA',
  viewer: 'Viewer',
};

const getInitials = (name = 'U') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

export const TeamMembersPage = () => {
  const { projectId: routeProjectId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { currentProject, activeRole, refreshWorkspaceMeta } = useWorkspace();
  const projectId = routeProjectId || currentProject?._id || '';
  const canManage = ['project_lead', 'project_manager'].includes(activeRole);
  const canInvite = ['project_lead', 'project_manager', 'developer', 'tester'].includes(activeRole);
  const canInviteManagers = ['project_lead', 'project_manager'].includes(activeRole);

  const [members, setMembers] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [emailStatus, setEmailStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');

  // Add / Invite modal
  const [modalOpen, setModalOpen] = useState(false);
  const [addMode, setAddMode] = useState('direct'); // 'direct' | 'invite'
  const [directEmail, setDirectEmail] = useState('');
  const [inviteEmails, setInviteEmails] = useState('');
  const [inviteRole, setInviteRole] = useState('developer');
  const [inviteMessage, setInviteMessage] = useState('');
  const [modalError, setModalError] = useState('');
  const [offerEmailInvite, setOfferEmailInvite] = useState(false);
  const [saving, setSaving] = useState(false);

  const [removeTarget, setRemoveTarget] = useState(null);

  const loadData = useCallback(async () => {
    if (!projectId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const memberList = await projectService.getMembers(projectId);
      setMembers(memberList);

      if (canInvite) {
        const [invList, smtp] = await Promise.all([
          invitationService.listByProject(projectId).catch(() => []),
          invitationService.getEmailStatus().catch(() => null),
        ]);
        setInvitations(invList);
        setEmailStatus(smtp);
      } else {
        setInvitations([]);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [projectId, canInvite]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!projectId) return undefined;
    const socket = getSocket();
    if (!socket) return undefined;

    const onMembersUpdated = (payload) => {
      if (!payload?.projectId || payload.projectId === projectId) loadData();
    };
    socket.on('project:members_updated', onMembersUpdated);
    return () => socket.off('project:members_updated', onMembersUpdated);
  }, [projectId, loadData]);

  const openModal = (mode = 'direct') => {
    setAddMode(mode);
    setDirectEmail('');
    setInviteEmails('');
    setInviteRole('developer');
    setInviteMessage('');
    setModalError('');
    setOfferEmailInvite(false);
    setModalOpen(true);
  };

  const handleDirectAdd = async (e) => {
    e.preventDefault();
    const cleaned = directEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
      setModalError('Enter a valid email address');
      return;
    }
    setSaving(true);
    setModalError('');
    setOfferEmailInvite(false);
    setSuccessMsg('');
    try {
      await projectService.addMember(projectId, { email: cleaned, role: inviteRole });
      setModalOpen(false);
      setSuccessMsg(`${cleaned} was added directly to the project team.`);
      await Promise.all([loadData(), refreshWorkspaceMeta(projectId)]);
    } catch (err) {
      setModalError(err.message);
      if (err.code === 'USER_NOT_FOUND' || err.status === 404) {
        setOfferEmailInvite(true);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSendInvites = async (e) => {
    e.preventDefault();
    const parsedEmails = Array.from(
      new Set(
        inviteEmails
          .split(/[\s,;]+/)
          .map((item) => item.trim().toLowerCase())
          .filter(Boolean)
      )
    );
    if (parsedEmails.length === 0) {
      setModalError('Enter at least one valid email address');
      return;
    }
    setSaving(true);
    setModalError('');
    setSuccessMsg('');
    try {
      const result = await invitationService.sendInvites(projectId, {
        invites: parsedEmails.map((email) => ({ email, role: inviteRole })),
        message: inviteMessage.trim(),
      });
      const sentCount = result.sent?.length || 0;
      const failText = (result.failed || []).map((f) => `${f.email}: ${f.reason}`).join('; ');
      if (sentCount === 0) {
        throw new Error(failText || 'No invitations were sent');
      }
      setModalOpen(false);
      setSuccessMsg(
        `Sent ${sentCount} email invitation${sentCount > 1 ? 's' : ''}.${failText ? ` Failed: ${failText}` : ''}`
      );
      await Promise.all([loadData(), refreshWorkspaceMeta(projectId)]);
    } catch (err) {
      setModalError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleRoleChange = async (userId, nextRole) => {
    setError('');
    setSuccessMsg('');
    try {
      await projectService.updateMemberRole(projectId, userId, nextRole);
      setSuccessMsg('Member role updated.');
      await Promise.all([loadData(), refreshWorkspaceMeta(projectId)]);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRemove = async () => {
    if (!removeTarget) return;
    setSaving(true);
    setError('');
    try {
      await projectService.removeMember(projectId, removeTarget.user._id);
      setRemoveTarget(null);
      setSuccessMsg('Member removed from project.');
      await Promise.all([loadData(), refreshWorkspaceMeta(projectId)]);
    } catch (err) {
      setError(err.message);
      setRemoveTarget(null);
    } finally {
      setSaving(false);
    }
  };

  const handleResendInvite = async (invitationId) => {
    setError('');
    setSuccessMsg('');
    try {
      await invitationService.resend(projectId, invitationId);
      setSuccessMsg('Invitation email resent.');
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRevokeInvite = async (invitationId) => {
    setError('');
    setSuccessMsg('');
    try {
      await invitationService.revoke(projectId, invitationId);
      setSuccessMsg('Invitation revoked.');
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  if (!projectId) {
    return (
      <div className={pageStyles.page}>
        <PageHeader eyebrow="Team" title="Project Team Members" />
        <EmptyState
          icon={Users}
          title="No project selected"
          description="Select or create a project first to view and manage its team members."
          action={
            <Button variant="primary" icon={Briefcase} onClick={() => navigate('/projects')}>
              Select Project
            </Button>
          }
        />
      </div>
    );
  }

  const q = search.trim().toLowerCase();
  const filtered = members.filter((m) => {
    const matchRole = roleFilter === 'all' || m.role === roleFilter;
    const matchQ =
      !q ||
      m.user?.name?.toLowerCase().includes(q) ||
      m.user?.email?.toLowerCase().includes(q);
    return matchRole && matchQ;
  });

  const avgCapacity =
    members.length > 0
      ? Math.max(
          15,
          100 -
            Math.round(
              (members.reduce((sum, m) => sum + Math.min(10, m.activeTaskCount || 0), 0) /
                (members.length * 10)) *
                100
            )
        )
      : 100;

  const currentUserId = user?.id || user?._id;
  const pendingInvitesCount = invitations.filter((i) => i.status === 'pending').length;

  return (
    <div className={pageStyles.page}>
      <PageHeader
        eyebrow={currentProject ? `${currentProject.key} · Team` : 'Project Team'}
        title="Team Members"
        subtitle="Add teammates instantly, send Gmail invitations, and manage project roles."
        actions={
          canInvite && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Button variant="secondary" icon={Mail} onClick={() => openModal('invite')}>
                Invite via Email
              </Button>
              <Button variant="primary" icon={Plus} onClick={() => openModal('direct')}>
                Add Member
              </Button>
            </div>
          )
        }
      />

      <div className={pageStyles.kpiGrid3}>
        <GlassPanel padding="md" className={pageStyles.kpiCard}>
          <div className={pageStyles.kpiIconBox}>
            <Users size={18} />
          </div>
          <div className={pageStyles.kpiMeta}>
            <span className={pageStyles.kpiLabel}>Project Members</span>
            <span className={pageStyles.kpiValue}>{members.length}</span>
            <span className={pageStyles.kpiHint}>
              {members.filter((m) => ['project_lead', 'project_manager'].includes(m.role)).length} lead / manager(s)
            </span>
          </div>
        </GlassPanel>

        <GlassPanel padding="md" className={pageStyles.kpiCard}>
          <div className={pageStyles.kpiIconBox}>
            <Activity size={18} />
          </div>
          <div className={pageStyles.kpiMeta}>
            <span className={pageStyles.kpiLabel}>Team Capacity</span>
            <span className={pageStyles.kpiValue}>{avgCapacity}%</span>
            <span className={pageStyles.kpiHint}>Available bandwidth</span>
          </div>
        </GlassPanel>

        <GlassPanel padding="md" className={pageStyles.kpiCard}>
          <div className={pageStyles.kpiIconBox}>
            <Briefcase size={18} />
          </div>
          <div className={pageStyles.kpiMeta}>
            <span className={pageStyles.kpiLabel}>Pending Invitations</span>
            <span className={pageStyles.kpiValue}>{pendingInvitesCount}</span>
            <span className={pageStyles.kpiHint}>
              {emailStatus?.verified ? `Gmail ready (${emailStatus.sender})` : 'Awaiting acceptance'}
            </span>
          </div>
        </GlassPanel>
      </div>

      <GlassPanel padding="sm">
        <div className={pageStyles.toolbar}>
          <div className={pageStyles.toolbarLeft}>
            <div className={pageStyles.searchInputWrap}>
              <Search size={14} className={pageStyles.searchIcon} />
              <input
                type="search"
                className={`${pageStyles.input} ${pageStyles.searchInput}`}
                placeholder="Search by name or email"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              className={pageStyles.select}
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
            >
              <option value="all">All Roles</option>
              <option value="project_lead">Project Lead</option>
              <option value="project_manager">Project Manager</option>
              <option value="developer">Developer</option>
              <option value="tester">Tester / QA</option>
              <option value="viewer">Viewer</option>
            </select>
          </div>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {filtered.length} member{filtered.length === 1 ? '' : 's'}
          </span>
        </div>
      </GlassPanel>

      {error && <div className={pageStyles.bannerError}>{error}</div>}
      {successMsg && <div className={pageStyles.bannerSuccess}>{successMsg}</div>}

      {loading ? (
        <LoadingState label="Loading project team..." />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={UserPlus}
          title="No members match filter"
          description="Try clearing the search query or add teammates to this project."
        />
      ) : (
        <GlassPanel padding="none" className={pageStyles.tableWrap}>
          <table className={pageStyles.table}>
            <thead>
              <tr>
                <th>Member</th>
                <th>Role</th>
                <th>Completed</th>
                <th>Workload</th>
                <th>Status</th>
                {canManage && <th style={{ textAlign: 'right' }}>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {filtered.map((m) => {
                const workloadPct = Math.min(100, (m.activeTaskCount || 0) * 15);
                const isSelf = m.user._id === currentUserId;
                return (
                  <tr key={m.user._id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div className={pageStyles.avatar}>{getInitials(m.user.name)}</div>
                        <div>
                          <div style={{ fontWeight: 600 }}>{m.user.name} {isSelf && '(You)'}</div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{m.user.email}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      {canManage ? (
                        <select
                          className={pageStyles.select}
                          value={m.role}
                          onChange={(e) => handleRoleChange(m.user._id, e.target.value)}
                          disabled={m.role === 'project_lead' && activeRole !== 'project_lead'}
                        >
                          <option value="project_lead">Project Lead</option>
                          <option value="project_manager">Project Manager</option>
                          <option value="developer">Developer</option>
                          <option value="tester">Tester / QA</option>
                          <option value="viewer">Viewer</option>
                        </select>
                      ) : (
                        <Badge variant="outline">{ROLE_LABELS[m.role] || m.role}</Badge>
                      )}
                    </td>
                    <td>{m.completedCount ?? 0} done</td>
                    <td style={{ minWidth: 160 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div className={pageStyles.progressTrack}>
                          <div className={pageStyles.progressFill} style={{ width: `${workloadPct}%` }} />
                        </div>
                        <span style={{ fontSize: 11, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                          {m.activeTaskCount || 0} open
                        </span>
                      </div>
                    </td>
                    <td>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                        <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--text-primary)' }} />
                        Active
                      </span>
                    </td>
                    {canManage && (
                      <td style={{ textAlign: 'right' }}>
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={Trash2}
                          disabled={isSelf}
                          onClick={() => setRemoveTarget(m)}
                        >
                          Remove
                        </Button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </GlassPanel>
      )}

      {canInvite && invitations.length > 0 && (
        <GlassPanel padding="md">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <div>
              <h2 style={{ fontSize: 'var(--text-base)', fontWeight: 600 }}>Project Invitations</h2>
              <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                Track pending, accepted, expired, and revoked invitations for this project.
              </p>
            </div>
            <Badge variant="outline" mono>{invitations.length} total</Badge>
          </div>
          <div className={pageStyles.tableWrap}>
            <table className={pageStyles.table}>
              <thead>
                <tr>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Expires</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {invitations.map((inv) => (
                  <tr key={inv._id}>
                    <td><strong>{inv.email}</strong></td>
                    <td><Badge variant="neutral">{ROLE_LABELS[inv.role] || inv.role}</Badge></td>
                    <td>
                      <Badge variant={inv.status === 'pending' ? 'contrast' : 'outline'} mono>
                        {inv.status}
                      </Badge>
                    </td>
                    <td style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {new Date(inv.expiresAt).toLocaleDateString()}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      {canManage && ['pending', 'expired'].includes(inv.status) && (
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                          <Button size="sm" variant="ghost" icon={RefreshCw} onClick={() => handleResendInvite(inv._id)}>
                            Resend
                          </Button>
                          <Button size="sm" variant="ghost" icon={XCircle} onClick={() => handleRevokeInvite(inv._id)}>
                            Revoke
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </GlassPanel>
      )}

      {modalOpen && (
        <div className={modalStyles.overlay} onClick={() => setModalOpen(false)}>
          <div className={modalStyles.modalShell} onClick={(e) => e.stopPropagation()}>
            <GlassPanel elevated padding="lg" className={modalStyles.modal}>
              <div className={modalStyles.modalHead}>
                <h2 className={modalStyles.modalTitle}>Add or Invite Team Member</h2>
              </div>

              <div className={pageStyles.pillTabs} style={{ alignSelf: 'flex-start' }}>
                <button
                  type="button"
                  className={`${pageStyles.pillTab} ${addMode === 'direct' ? pageStyles.pillTabActive : ''}`}
                  onClick={() => {
                    setAddMode('direct');
                    setModalError('');
                    setOfferEmailInvite(false);
                  }}
                >
                  Instant Add (Registered)
                </button>
                <button
                  type="button"
                  className={`${pageStyles.pillTab} ${addMode === 'invite' ? pageStyles.pillTabActive : ''}`}
                  onClick={() => {
                    setAddMode('invite');
                    setModalError('');
                    setOfferEmailInvite(false);
                  }}
                >
                  Invite via Gmail
                </button>
              </div>

              {addMode === 'direct' ? (
                <form onSubmit={handleDirectAdd} className={modalStyles.form}>
                  <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    Add someone who already has a TaskFlow Pro account immediately without waiting for email confirmation.
                  </p>
                  <div className={modalStyles.field}>
                    <label className={modalStyles.label}>Registered User Email *</label>
                    <input
                      type="email"
                      className={modalStyles.input}
                      value={directEmail}
                      onChange={(e) => setDirectEmail(e.target.value)}
                      placeholder="teammate@company.com"
                      required
                      autoFocus
                    />
                  </div>
                  <div className={modalStyles.field}>
                    <label className={modalStyles.label}>Project Role</label>
                    <select
                      className={modalStyles.select}
                      value={inviteRole}
                      onChange={(e) => setInviteRole(e.target.value)}
                    >
                      {canInviteManagers && <option value="project_manager">Project Manager</option>}
                      <option value="developer">Developer</option>
                      <option value="tester">Tester / QA</option>
                      <option value="viewer">Viewer</option>
                    </select>
                  </div>
                  {modalError && <span className={modalStyles.error}>{modalError}</span>}
                  {offerEmailInvite && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      icon={Mail}
                      onClick={() => {
                        setInviteEmails(directEmail.trim());
                        setAddMode('invite');
                        setModalError('');
                        setOfferEmailInvite(false);
                      }}
                    >
                      Send Email Invitation to {directEmail.trim()} instead
                    </Button>
                  )}
                  <div className={modalStyles.actions}>
                    <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>Cancel</Button>
                    <Button type="submit" variant="primary" disabled={saving}>
                      {saving ? 'Adding...' : 'Add to Project'}
                    </Button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleSendInvites} className={modalStyles.form}>
                  <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    Send a secure invitation link via Gmail SMTP{emailStatus?.sender ? ` (${emailStatus.sender})` : ''}. Separate multiple emails with commas or new lines.
                  </p>
                  <div className={modalStyles.field}>
                    <label className={modalStyles.label}>Email Address(es) *</label>
                    <textarea
                      className={modalStyles.textarea}
                      value={inviteEmails}
                      onChange={(e) => setInviteEmails(e.target.value)}
                      placeholder="alex@company.com, sam@company.com"
                      rows={2}
                      required
                      autoFocus
                    />
                  </div>
                  <div className={modalStyles.field}>
                    <label className={modalStyles.label}>Project Role</label>
                    <select
                      className={modalStyles.select}
                      value={inviteRole}
                      onChange={(e) => setInviteRole(e.target.value)}
                    >
                      {canInviteManagers && <option value="project_manager">Project Manager</option>}
                      <option value="developer">Developer</option>
                      <option value="tester">Tester / QA</option>
                      <option value="viewer">Viewer</option>
                    </select>
                  </div>
                  <div className={modalStyles.field}>
                    <label className={modalStyles.label}>Personal Message (Optional)</label>
                    <input
                      type="text"
                      className={modalStyles.input}
                      value={inviteMessage}
                      onChange={(e) => setInviteMessage(e.target.value)}
                      placeholder="Welcome to our sprint team!"
                    />
                  </div>
                  {modalError && <span className={modalStyles.error}>{modalError}</span>}
                  <div className={modalStyles.actions}>
                    <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>Cancel</Button>
                    <Button type="submit" variant="primary" disabled={saving}>
                      {saving ? 'Sending...' : 'Send Invitation(s)'}
                    </Button>
                  </div>
                </form>
              )}
            </GlassPanel>
          </div>
        </div>
      )}

      {removeTarget && (
        <ConfirmModal
          title="Remove Member"
          message={`Remove ${removeTarget.user?.name} from this project? Their assigned issues will become unassigned.`}
          confirmLabel="Remove Member"
          loading={saving}
          onConfirm={handleRemove}
          onClose={() => setRemoveTarget(null)}
        />
      )}
    </div>
  );
};
