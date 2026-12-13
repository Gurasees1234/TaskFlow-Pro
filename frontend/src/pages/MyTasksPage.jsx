import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, CheckSquare, Clock, Plus, Search, Zap } from 'lucide-react';
import { useWorkspace } from '../hooks/useWorkspace';
import { issueService } from '../services/issueService';
import { sprintService } from '../services/sprintService';
import { PageHeader } from '../components/common/PageHeader';
import { GlassPanel } from '../components/ui/GlassPanel';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { EmptyState, ErrorState, LoadingState } from '../components/common/StateViews';
import { CreateIssueModal } from '../components/common/CreateIssueModal';
import { IssueDetailModal } from '../components/common/IssueDetailModal';
import pageStyles from './WorkspacePages.module.css';

export const MyTasksPage = () => {
  const { projectId: routeProjectId } = useParams();
  const { currentProject, projects, refreshWorkspaceMeta } = useWorkspace();
  const scopedProjectId = routeProjectId || currentProject?._id || '';

  const [issues, setIssues] = useState([]);
  const [sprints, setSprints] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [sprintFilter, setSprintFilter] = useState('');
  const [dueFilter, setDueFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [selectedIssueId, setSelectedIssueId] = useState(null);

  const loadTasks = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [list, sprintList] = await Promise.all([
        issueService.listMy({
          projectId: scopedProjectId || undefined,
          status: statusFilter || undefined,
          priority: priorityFilter || undefined,
          type: typeFilter || undefined,
          sprintId: sprintFilter || undefined,
          dueFilter: dueFilter || undefined,
        }),
        scopedProjectId ? sprintService.listByProject(scopedProjectId).catch(() => []) : Promise.resolve([]),
      ]);
      setIssues(list);
      setSprints(sprintList);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [scopedProjectId, statusFilter, priorityFilter, typeFilter, sprintFilter, dueFilter]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const handleStatusChange = async (id, status) => {
    try {
      await issueService.changeStatus(id, status);
      await Promise.all([loadTasks(), refreshWorkspaceMeta(scopedProjectId)]);
    } catch (err) {
      setError(err.message);
    }
  };

  const now = new Date();
  const soon = new Date(now.getTime() + 7 * 86400000);
  const overdueCount = issues.filter((i) => i.status !== 'done' && i.dueDate && new Date(i.dueDate) < now).length;
  const dueSoonCount = issues.filter(
    (i) => i.status !== 'done' && i.dueDate && new Date(i.dueDate) >= now && new Date(i.dueDate) <= soon
  ).length;
  const inProgressCount = issues.filter((i) => ['in_progress', 'in_review', 'testing'].includes(i.status)).length;
  const doneCount = issues.filter((i) => i.status === 'done').length;

  const filtered = issues.filter((iss) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return iss.title.toLowerCase().includes(q) || (iss.issueKey && iss.issueKey.toLowerCase().includes(q));
  });

  return (
    <div className={pageStyles.page}>
      <PageHeader
        eyebrow={currentProject ? `${currentProject.key} · My Work` : 'Overview'}
        title="My Tasks"
        subtitle={
          scopedProjectId
            ? `Issues and work tokens assigned to you in ${currentProject?.name || 'this project'}.`
            : 'Issues and work tokens assigned to you across your projects.'
        }
        actions={
          <Button variant="primary" icon={Plus} onClick={() => setShowCreate(true)} disabled={projects.length === 0}>
            New Task
          </Button>
        }
      />

      <div className={pageStyles.kpiGrid4}>
        <GlassPanel padding="md" className={pageStyles.kpiCard}>
          <div className={pageStyles.kpiIconBox}><AlertTriangle size={18} /></div>
          <div className={pageStyles.kpiMeta}>
            <span className={pageStyles.kpiLabel}>Overdue</span>
            <span className={pageStyles.kpiValue}>{overdueCount}</span>
          </div>
        </GlassPanel>
        <GlassPanel padding="md" className={pageStyles.kpiCard}>
          <div className={pageStyles.kpiIconBox}><Clock size={18} /></div>
          <div className={pageStyles.kpiMeta}>
            <span className={pageStyles.kpiLabel}>Due Soon (7d)</span>
            <span className={pageStyles.kpiValue}>{dueSoonCount}</span>
          </div>
        </GlassPanel>
        <GlassPanel padding="md" className={pageStyles.kpiCard}>
          <div className={pageStyles.kpiIconBox}><Zap size={18} /></div>
          <div className={pageStyles.kpiMeta}>
            <span className={pageStyles.kpiLabel}>In Progress</span>
            <span className={pageStyles.kpiValue}>{inProgressCount}</span>
          </div>
        </GlassPanel>
        <GlassPanel padding="md" className={pageStyles.kpiCard}>
          <div className={pageStyles.kpiIconBox}><CheckCircle2 size={18} /></div>
          <div className={pageStyles.kpiMeta}>
            <span className={pageStyles.kpiLabel}>Completed</span>
            <span className={pageStyles.kpiValue}>{doneCount}</span>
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
                placeholder="Search my tasks..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select className={pageStyles.select} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All Statuses</option>
              <option value="todo">To Do</option>
              <option value="in_progress">In Progress</option>
              <option value="in_review">In Review</option>
              <option value="testing">Testing</option>
              <option value="done">Done</option>
              <option value="blocked">Blocked</option>
            </select>

            <select className={pageStyles.select} value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
              <option value="">All Priorities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>

            <select className={pageStyles.select} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
              <option value="">All Types</option>
              <option value="task">Task</option>
              <option value="bug">Bug</option>
              <option value="story">Story</option>
              <option value="epic">Epic</option>
            </select>

            {sprints.length > 0 && (
              <select className={pageStyles.select} value={sprintFilter} onChange={(e) => setSprintFilter(e.target.value)}>
                <option value="">All Sprints</option>
                <option value="backlog">Backlog</option>
                {sprints.map((s) => (
                  <option key={s._id} value={s._id}>{s.name}</option>
                ))}
              </select>
            )}

            <select className={pageStyles.select} value={dueFilter} onChange={(e) => setDueFilter(e.target.value)}>
              <option value="">Any Due Date</option>
              <option value="overdue">Overdue</option>
              <option value="due_soon">Due Soon (7 days)</option>
              <option value="in_progress">Work in Progress</option>
              <option value="completed">Completed</option>
            </select>
          </div>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{filtered.length} tasks</span>
        </div>
      </GlassPanel>

      {loading ? (
        <LoadingState label="Loading your tasks..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadTasks} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title="No assigned tasks"
          description="You have no matching tasks assigned right now."
        />
      ) : (
        <GlassPanel padding="none" className={pageStyles.tableWrap}>
          <table className={pageStyles.table}>
            <thead>
              <tr>
                <th>Key</th>
                <th>Title</th>
                <th>Project</th>
                <th>Type</th>
                <th>Priority</th>
                <th>Due Date</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((iss) => (
                <tr key={iss._id}>
                  <td><Badge variant="outline" mono>{iss.issueKey}</Badge></td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <button type="button" onClick={() => setSelectedIssueId(iss._id)} style={{ fontWeight: 500, textAlign: 'left' }}>
                        {iss.title}
                      </button>
                      {iss.parentIssue?.issueKey && <Badge variant="neutral" mono>↳ {iss.parentIssue.issueKey}</Badge>}
                      {iss.subtaskCount > 0 && (
                        <Badge variant="outline" mono>{iss.completedSubtaskCount || 0}/{iss.subtaskCount} tokens</Badge>
                      )}
                    </div>
                  </td>
                  <td>{iss.project?.name || '—'}</td>
                  <td><Badge variant="neutral" mono>{iss.type}</Badge></td>
                  <td><Badge variant={iss.priority === 'critical' || iss.priority === 'high' ? 'contrast' : 'outline'} mono>{iss.priority}</Badge></td>
                  <td>{iss.dueDate ? new Date(iss.dueDate).toLocaleDateString() : '—'}</td>
                  <td>
                    <select
                      className={pageStyles.select}
                      value={iss.status}
                      onChange={(e) => handleStatusChange(iss._id, e.target.value)}
                    >
                      <option value="todo">To Do</option>
                      <option value="in_progress">In Progress</option>
                      <option value="in_review">In Review</option>
                      <option value="testing">Testing</option>
                      <option value="done">Done</option>
                      <option value="blocked">Blocked</option>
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
          defaultProjectId={scopedProjectId}
          sprints={sprints}
          onClose={() => setShowCreate(false)}
          onCreated={() => {
            loadTasks();
            refreshWorkspaceMeta(scopedProjectId);
          }}
        />
      )}

      {selectedIssueId && (
        <IssueDetailModal
          issueId={selectedIssueId}
          sprints={sprints}
          onClose={() => setSelectedIssueId(null)}
          onUpdated={loadTasks}
          onDeleted={loadTasks}
        />
      )}
    </div>
  );
};
