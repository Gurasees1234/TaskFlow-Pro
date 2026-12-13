import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, ListTodo, Plus, Search } from 'lucide-react';
import { useWorkspace } from '../hooks/useWorkspace';
import { backlogService } from '../services/backlogService';
import { sprintService } from '../services/sprintService';
import { getSocket } from '../services/socketService';
import { PageHeader } from '../components/common/PageHeader';
import { GlassPanel } from '../components/ui/GlassPanel';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { EmptyState, LoadingState } from '../components/common/StateViews';
import { CreateIssueModal } from '../components/common/CreateIssueModal';
import { IssueDetailModal } from '../components/common/IssueDetailModal';
import pageStyles from './WorkspacePages.module.css';

export const BacklogPage = () => {
  const { projectId: routeProjectId } = useParams();
  const { currentProject, activeRole, refreshWorkspaceMeta } = useWorkspace();
  const projectId = routeProjectId || currentProject?._id || '';
  const canEdit = ['project_lead', 'project_manager', 'developer', 'tester'].includes(activeRole);

  const [issues, setIssues] = useState([]);
  const [sprints, setSprints] = useState([]);
  const [priorityFilter, setPriorityFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [showCreate, setShowCreate] = useState(false);
  const [selectedIssueId, setSelectedIssueId] = useState(null);

  const loadBacklog = useCallback(async () => {
    if (!projectId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [backlogRes, sprintList] = await Promise.all([
        backlogService.getByProject(projectId, {
          priority: priorityFilter || undefined,
          type: typeFilter || undefined,
        }),
        sprintService.listByProject(projectId),
      ]);
      setIssues(backlogRes.issues || []);
      setSprints(sprintList);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [projectId, priorityFilter, typeFilter]);

  useEffect(() => {
    loadBacklog();
  }, [loadBacklog]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return undefined;
    const onSync = () => loadBacklog();
    socket.on('issue:created', onSync);
    socket.on('issue:updated', onSync);
    socket.on('issue:deleted', onSync);
    socket.on('backlog:reordered', onSync);
    return () => {
      socket.off('issue:created', onSync);
      socket.off('issue:updated', onSync);
      socket.off('issue:deleted', onSync);
      socket.off('backlog:reordered', onSync);
    };
  }, [loadBacklog]);

  const handleMoveToSprint = async (issueId, sprintId) => {
    if (!sprintId) return;
    setError('');
    try {
      await backlogService.moveToSprint(issueId, sprintId);
      await Promise.all([loadBacklog(), refreshWorkspaceMeta(projectId)]);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleReorder = async (index, direction) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= filtered.length) return;
    const item = filtered[index];
    const swapTarget = filtered[targetIdx];
    const copy = [...issues];
    const aIdx = copy.findIndex((i) => i._id === item._id);
    const bIdx = copy.findIndex((i) => i._id === swapTarget._id);
    if (aIdx < 0 || bIdx < 0) return;

    [copy[aIdx], copy[bIdx]] = [copy[bIdx], copy[aIdx]];
    setIssues(copy);
    try {
      await backlogService.reorder(projectId, copy.map((i) => i._id));
    } catch (err) {
      setError(err.message);
      await loadBacklog();
    }
  };

  if (!projectId) {
    return (
      <div className={pageStyles.page}>
        <PageHeader eyebrow="Backlog" title="Product Backlog" />
        <EmptyState icon={ListTodo} title="No project selected" description="Select or create a project to manage its backlog." />
      </div>
    );
  }

  const filtered = issues.filter((iss) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return iss.title.toLowerCase().includes(q) || (iss.issueKey && iss.issueKey.toLowerCase().includes(q));
  });

  const activeOrPlannedSprints = sprints.filter((s) => s.status !== 'completed');

  return (
    <div className={pageStyles.page}>
      <PageHeader
        eyebrow={currentProject ? `${currentProject.key} · Backlog` : 'Backlog'}
        title="Product Backlog"
        subtitle="Prioritize unscheduled issues, divide stories into tokens, and assign them to sprints."
        actions={
          canEdit && (
            <Button variant="primary" icon={Plus} onClick={() => setShowCreate(true)}>
              Add Backlog Issue
            </Button>
          )
        }
      />

      <GlassPanel padding="sm">
        <div className={pageStyles.toolbar}>
          <div className={pageStyles.toolbarLeft}>
            <div className={pageStyles.searchInputWrap}>
              <Search size={14} className={pageStyles.searchIcon} />
              <input
                type="search"
                className={`${pageStyles.input} ${pageStyles.searchInput}`}
                placeholder="Search backlog issues..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select className={pageStyles.select} value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
              <option value="">All Priorities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>

            <select className={pageStyles.select} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
              <option value="">All Types</option>
              <option value="story">Story</option>
              <option value="task">Task</option>
              <option value="bug">Bug</option>
              <option value="epic">Epic</option>
            </select>
          </div>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{filtered.length} unscheduled</span>
        </div>
      </GlassPanel>

      {error && <div className={pageStyles.bannerError}>{error}</div>}

      {loading ? (
        <LoadingState label="Loading project backlog..." />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={ListTodo}
          title="Backlog is clear"
          description="No unscheduled issues match your filter. Add a new backlog item or inspect active sprints."
          action={
            canEdit && (
              <Button variant="primary" icon={Plus} onClick={() => setShowCreate(true)}>
                Create Backlog Item
              </Button>
            )
          }
        />
      ) : (
        <GlassPanel padding="none" className={pageStyles.tableWrap}>
          <table className={pageStyles.table}>
            <thead>
              <tr>
                <th>Order</th>
                <th>Key</th>
                <th>Issue</th>
                <th>Type</th>
                <th>Priority</th>
                <th>Points</th>
                <th>Assignee</th>
                <th>Move to Sprint</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((iss, idx) => (
                <tr key={iss._id}>
                  <td>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button type="button" onClick={() => handleReorder(idx, -1)} title="Move up" disabled={!canEdit}>
                        <ArrowUp size={13} />
                      </button>
                      <button type="button" onClick={() => handleReorder(idx, 1)} title="Move down" disabled={!canEdit}>
                        <ArrowDown size={13} />
                      </button>
                    </div>
                  </td>
                  <td><Badge variant="outline" mono>{iss.issueKey || 'ISS'}</Badge></td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => setSelectedIssueId(iss._id)}
                        style={{ fontWeight: 500, textAlign: 'left' }}
                      >
                        {iss.title}
                      </button>
                      {iss.parentIssue?.issueKey && (
                        <Badge variant="neutral" mono>↳ {iss.parentIssue.issueKey}</Badge>
                      )}
                      {iss.subtaskCount > 0 && (
                        <Badge variant="outline" mono>
                          {iss.completedSubtaskCount || 0}/{iss.subtaskCount} tokens
                        </Badge>
                      )}
                    </div>
                  </td>
                  <td><Badge variant="neutral" mono>{iss.type}</Badge></td>
                  <td>
                    <Badge variant={iss.priority === 'critical' || iss.priority === 'high' ? 'contrast' : 'outline'} mono>
                      {iss.priority}
                    </Badge>
                  </td>
                  <td><Badge variant="outline" mono>{iss.storyPoints || 1} pt</Badge></td>
                  <td>{iss.assignee?.name || 'Unassigned'}</td>
                  <td>
                    <select
                      className={pageStyles.select}
                      defaultValue=""
                      disabled={!canEdit || activeOrPlannedSprints.length === 0}
                      onChange={(e) => handleMoveToSprint(iss._id, e.target.value)}
                    >
                      <option value="" disabled>
                        {activeOrPlannedSprints.length === 0 ? 'Create sprint first' : 'Assign sprint...'}
                      </option>
                      {activeOrPlannedSprints.map((s) => (
                        <option key={s._id} value={s._id}>{s.name} ({s.status})</option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </GlassPanel>
      )}

      {showCreate && (
        <CreateIssueModal
          defaultProjectId={projectId}
          sprints={sprints}
          onClose={() => setShowCreate(false)}
          onCreated={() => {
            loadBacklog();
            refreshWorkspaceMeta(projectId);
          }}
        />
      )}

      {selectedIssueId && (
        <IssueDetailModal
          issueId={selectedIssueId}
          sprints={sprints}
          onClose={() => setSelectedIssueId(null)}
          onUpdated={() => {
            loadBacklog();
            refreshWorkspaceMeta(projectId);
          }}
          onDeleted={() => {
            loadBacklog();
            refreshWorkspaceMeta(projectId);
          }}
        />
      )}
    </div>
  );
};
