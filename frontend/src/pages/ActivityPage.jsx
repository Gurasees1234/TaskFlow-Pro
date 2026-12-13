import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Activity } from 'lucide-react';
import { useWorkspace } from '../hooks/useWorkspace';
import { activityService } from '../services/activityService';
import { getSocket } from '../services/socketService';
import { PageHeader } from '../components/common/PageHeader';
import { GlassPanel } from '../components/ui/GlassPanel';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { EmptyState, ErrorState, LoadingState } from '../components/common/StateViews';
import { IssueDetailModal } from '../components/common/IssueDetailModal';
import pageStyles from './WorkspacePages.module.css';

const getInitials = (name = 'U') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

const formatAction = (act) => {
  const map = {
    'issue.created': 'created issue',
    'issue.updated': 'updated issue',
    'issue.status_changed': `changed status (${act.meta?.from || ''} → ${act.meta?.to || ''})`,
    'issue.priority_changed': `changed priority (${act.meta?.from || ''} → ${act.meta?.to || ''})`,
    'issue.assigned': 'assigned issue',
    'issue.reassigned': 'reassigned issue',
    'issue.deleted': 'deleted issue',
    'project.created': 'created project',
    'project.updated': 'updated project',
    'project.archived': 'archived project',
    'project.leadership_transferred': 'transferred project leadership',
    'sprint.created': 'created sprint',
    'sprint.started': 'started sprint',
    'sprint.completed': 'completed sprint',
    'comment.added': 'commented on',
    'member.invited': 'invited teammate',
    'member.joined': 'joined project',
    'member.removed': 'removed member',
    'member.role_changed': 'changed member role',
    'invitation.revoked': 'revoked invitation',
    'attachment.uploaded': 'uploaded attachment',
    'document.created': 'created document',
  };
  return map[act.action] || act.action;
};

export const ActivityPage = () => {
  const { projectId: routeProjectId } = useParams();
  const { currentProject } = useWorkspace();
  const projectId = routeProjectId || currentProject?._id || '';

  const [activities, setActivities] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [entityFilter, setEntityFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedIssueId, setSelectedIssueId] = useState(null);

  const loadActivity = useCallback(async () => {
    if (!projectId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await activityService.listByProject(projectId, {
        entity: entityFilter || undefined,
        from: fromDate || undefined,
        to: toDate || undefined,
        page,
        limit: 30,
      });
      setActivities(res.activities || []);
      setTotal(res.total || 0);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [projectId, entityFilter, fromDate, toDate, page]);

  useEffect(() => {
    loadActivity();
  }, [loadActivity]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return undefined;
    const onNew = (entry) => {
      if (!entry?.project || (entry.project._id || entry.project) === projectId) {
        setActivities((prev) => [entry, ...prev]);
        setTotal((t) => t + 1);
      }
    };
    socket.on('activity:new', onNew);
    return () => socket.off('activity:new', onNew);
  }, [projectId]);

  if (!projectId) {
    return (
      <div className={pageStyles.page}>
        <PageHeader eyebrow="Activity" title="Activity & Audit Log" />
        <EmptyState icon={Activity} title="No project selected" description="Open a project to inspect its immutable audit trail." />
      </div>
    );
  }

  return (
    <div className={pageStyles.page}>
      <PageHeader
        eyebrow={currentProject ? `${currentProject.key} · Audit` : 'Activity'}
        title="Activity & Audit Log"
        subtitle="Immutable chronological record of issues, sprints, comments, members, and project changes."
      />

      <GlassPanel padding="sm">
        <div className={pageStyles.toolbar}>
          <div className={pageStyles.toolbarLeft}>
            <select
              className={pageStyles.select}
              value={entityFilter}
              onChange={(e) => {
                setPage(1);
                setEntityFilter(e.target.value);
              }}
            >
              <option value="">All Events</option>
              <option value="Issue">Issues</option>
              <option value="Project">Projects</option>
              <option value="Sprint">Sprints</option>
              <option value="Member">Members</option>
              <option value="Invitation">Invitations</option>
              <option value="Comment">Comments</option>
              <option value="Attachment">Attachments</option>
              <option value="Document">Documents</option>
            </select>

            <input
              type="date"
              className={pageStyles.input}
              value={fromDate}
              onChange={(e) => {
                setPage(1);
                setFromDate(e.target.value);
              }}
              title="From date"
            />
            <input
              type="date"
              className={pageStyles.input}
              value={toDate}
              onChange={(e) => {
                setPage(1);
                setToDate(e.target.value);
              }}
              title="To date"
            />
          </div>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {total} event{total === 1 ? '' : 's'}
          </span>
        </div>
      </GlassPanel>

      {loading ? (
        <LoadingState label="Loading activity feed..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadActivity} />
      ) : activities.length === 0 ? (
        <EmptyState
          icon={Activity}
          title="No recorded activity yet"
          description="Actions across issues, projects, sprints, and team members appear here automatically."
        />
      ) : (
        <GlassPanel padding="md">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {activities.map((act) => (
              <div
                key={act._id}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  gap: 12,
                  paddingBottom: 12,
                  borderBottom: '1px solid var(--border-subtle)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                  <div className={pageStyles.avatar}>{getInitials(act.actor?.name)}</div>
                  <div>
                    <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-primary)' }}>
                      <strong>{act.actor?.name || 'Member'}</strong>{' '}
                      <span style={{ color: 'var(--text-secondary)' }}>{formatAction(act)}</span>{' '}
                      {act.entity === 'Issue' && act.entityId && act.action !== 'issue.deleted' ? (
                        <button
                          type="button"
                          onClick={() => setSelectedIssueId(act.entityId)}
                          style={{ fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 3 }}
                        >
                          {act.entityTitle}
                        </button>
                      ) : (
                        <strong>{act.entityTitle}</strong>
                      )}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
                      {act.entity && <Badge variant="outline" mono>{act.entity}</Badge>}
                      {act.project?.name && <Badge variant="neutral">{act.project.name}</Badge>}
                    </div>
                  </div>
                </div>
                <span style={{ fontSize: 11, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                  {new Date(act.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>

          {total > 30 && (
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
              <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Previous
              </Button>
              <Button size="sm" variant="secondary" disabled={page * 30 >= total} onClick={() => setPage((p) => p + 1)}>
                Next
              </Button>
            </div>
          )}
        </GlassPanel>
      )}

      {selectedIssueId && (
        <IssueDetailModal
          issueId={selectedIssueId}
          onClose={() => setSelectedIssueId(null)}
          onUpdated={loadActivity}
          onDeleted={loadActivity}
        />
      )}
    </div>
  );
};
