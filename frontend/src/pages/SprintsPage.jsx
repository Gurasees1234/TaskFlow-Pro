import { Fragment, useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  GitBranch,
  Layers,
  Pencil,
  Play,
  Plus,
  Trash2,
  Zap,
} from 'lucide-react';
import { useWorkspace } from '../hooks/useWorkspace';
import { sprintService } from '../services/sprintService';
import { issueService } from '../services/issueService';
import { backlogService } from '../services/backlogService';
import { getSocket } from '../services/socketService';
import { PageHeader } from '../components/common/PageHeader';
import { GlassPanel } from '../components/ui/GlassPanel';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { EmptyState, LoadingState } from '../components/common/StateViews';
import { ConfirmModal } from '../components/common/ConfirmModal';
import { IssueDetailModal } from '../components/common/IssueDetailModal';
import modalStyles from '../components/dashboard/ModalOverlay.module.css';
import pageStyles from './WorkspacePages.module.css';

const STATUS_LABELS = {
  todo: 'To Do',
  in_progress: 'In Progress',
  in_review: 'In Review',
  testing: 'Testing',
  done: 'Done',
  blocked: 'Blocked',
};

export const SprintsPage = () => {
  const { projectId: routeProjectId, sprintId: routeSprintId } = useParams();
  const navigate = useNavigate();
  const { currentProject, members, activeRole, refreshWorkspaceMeta } = useWorkspace();
  const projectId = routeProjectId || currentProject?._id || '';
  const canManage = ['project_lead', 'project_manager'].includes(activeRole);
  const canEditIssues = ['project_lead', 'project_manager', 'developer', 'tester'].includes(activeRole);

  const [sprints, setSprints] = useState([]);
  const [sprintIssuesMap, setSprintIssuesMap] = useState({});
  const [backlogIssues, setBacklogIssues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [completionSummary, setCompletionSummary] = useState(null);
  const [expandedParents, setExpandedParents] = useState({});

  // Create / Edit Sprint Modal
  const [showModal, setShowModal] = useState(false);
  const [editingSprint, setEditingSprint] = useState(null);
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10));
  const [goal, setGoal] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Divide Issue into Tokens Modal
  const [divideTarget, setDivideTarget] = useState(null);
  const [divideText, setDivideText] = useState('');
  const [divideAssignee, setDivideAssignee] = useState('');
  const [dividePoints, setDividePoints] = useState(1);

  // Complete Sprint Modal
  const [completeTarget, setCompleteTarget] = useState(null);
  const [incompleteAction, setIncompleteAction] = useState('backlog'); // 'backlog' | sprintId

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [selectedIssueId, setSelectedIssueId] = useState(null);

  const loadSprints = useCallback(async () => {
    if (!projectId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [sprintList, allIssuesRes, backlogRes] = await Promise.all([
        sprintService.listByProject(projectId),
        issueService.listByProject(projectId, { limit: 250 }),
        backlogService.getByProject(projectId, { limit: 100 }),
      ]);
      setSprints(sprintList);
      setBacklogIssues(backlogRes.issues || []);

      const map = {};
      for (const iss of allIssuesRes.issues || []) {
        const sid = iss.sprint?._id || iss.sprint;
        if (sid) {
          if (!map[sid]) map[sid] = [];
          map[sid].push(iss);
        }
      }
      setSprintIssuesMap(map);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadSprints();
  }, [loadSprints]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return undefined;
    const onSync = () => loadSprints();
    socket.on('sprint:updated', onSync);
    socket.on('issue:created', onSync);
    socket.on('issue:updated', onSync);
    socket.on('issue:deleted', onSync);
    return () => {
      socket.off('sprint:updated', onSync);
      socket.off('issue:created', onSync);
      socket.off('issue:updated', onSync);
      socket.off('issue:deleted', onSync);
    };
  }, [loadSprints]);

  const openCreateModal = () => {
    setEditingSprint(null);
    setName('');
    setGoal('');
    setStartDate(new Date().toISOString().slice(0, 10));
    setEndDate(new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10));
    setFormError('');
    setShowModal(true);
  };

  const openEditModal = (sprint) => {
    setEditingSprint(sprint);
    setName(sprint.name || '');
    setGoal(sprint.goal || '');
    setStartDate(sprint.startDate ? sprint.startDate.slice(0, 10) : new Date().toISOString().slice(0, 10));
    setEndDate(sprint.endDate ? sprint.endDate.slice(0, 10) : new Date().toISOString().slice(0, 10));
    setFormError('');
    setShowModal(true);
  };

  const handleSaveSprint = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Sprint name is required');
      return;
    }
    if (new Date(endDate) < new Date(startDate)) {
      setFormError('End date must not precede start date');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      if (editingSprint) {
        await sprintService.update(editingSprint._id, {
          name: name.trim(),
          startDate,
          endDate,
          goal: goal.trim(),
        });
      } else {
        await sprintService.create({
          name: name.trim(),
          projectId,
          startDate,
          endDate,
          goal: goal.trim(),
        });
      }
      setShowModal(false);
      await Promise.all([loadSprints(), refreshWorkspaceMeta(projectId)]);
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleStart = async (id) => {
    setError('');
    try {
      await sprintService.start(id);
      await Promise.all([loadSprints(), refreshWorkspaceMeta(projectId)]);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCompleteConfirm = async (e) => {
    e.preventDefault();
    if (!completeTarget) return;
    setSaving(true);
    setError('');
    try {
      const payload =
        incompleteAction === 'backlog'
          ? { moveIncompleteToBacklog: true }
          : { moveIncompleteToBacklog: false, targetSprintId: incompleteAction };
      const res = await sprintService.complete(completeTarget._id, payload);
      setCompletionSummary({ name: completeTarget.name, ...res.summary });
      setCompleteTarget(null);
      await Promise.all([loadSprints(), refreshWorkspaceMeta(projectId)]);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleAddBacklogIssue = async (sprintId, issueId) => {
    if (!issueId) return;
    setError('');
    try {
      await sprintService.addIssue(sprintId, issueId);
      await Promise.all([loadSprints(), refreshWorkspaceMeta(projectId)]);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRemoveIssue = async (sprintId, issueId) => {
    setError('');
    try {
      await sprintService.removeIssue(sprintId, issueId);
      await Promise.all([loadSprints(), refreshWorkspaceMeta(projectId)]);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleIssueStatusChange = async (issueId, status) => {
    setError('');
    try {
      await issueService.changeStatus(issueId, status);
      await Promise.all([loadSprints(), refreshWorkspaceMeta(projectId)]);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDivideSubmit = async (e) => {
    e.preventDefault();
    if (!divideTarget) return;
    const tokens = divideText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length >= 2)
      .map((line) => ({
        title: line,
        assignee: divideAssignee || undefined,
        storyPoints: Number(dividePoints) || 1,
      }));
    if (tokens.length === 0) {
      setFormError('Enter at least one work token (one per line, min 2 chars)');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      await issueService.createSubtasks(divideTarget._id, { tokens });
      setExpandedParents((prev) => ({ ...prev, [divideTarget._id]: true }));
      setDivideTarget(null);
      setDivideText('');
      await Promise.all([loadSprints(), refreshWorkspaceMeta(projectId)]);
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSprint = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await sprintService.remove(deleteTarget._id);
      setDeleteTarget(null);
      if (routeSprintId === deleteTarget._id) {
        navigate(`/projects/${projectId}/sprints`, { replace: true });
      }
      await Promise.all([loadSprints(), refreshWorkspaceMeta(projectId)]);
    } catch (err) {
      setError(err.message);
      setDeleteTarget(null);
    } finally {
      setSaving(false);
    }
  };

  if (!projectId) {
    return (
      <div className={pageStyles.page}>
        <PageHeader eyebrow="Sprints" title="Sprint Management" />
        <EmptyState icon={Zap} title="No project selected" description="Open a project first to plan and manage sprints." />
      </div>
    );
  }

  const displayedSprints = routeSprintId
    ? sprints.filter((s) => s._id === routeSprintId)
    : sprints;
  const activeSprint = sprints.find((s) => s.status === 'active');
  const plannedSprints = sprints.filter((s) => s.status === 'planned');

  return (
    <div className={pageStyles.page}>
      <PageHeader
        eyebrow={currentProject ? `${currentProject.key} · Sprints` : 'Sprints'}
        title={routeSprintId && displayedSprints[0] ? displayedSprints[0].name : 'Sprint Planning & Execution'}
        subtitle="Pull backlog items into sprints, divide work into small assignable tokens, and track sprint velocity."
        actions={
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {routeSprintId && (
              <Button variant="secondary" icon={ArrowLeft} onClick={() => navigate(`/projects/${projectId}/sprints`)}>
                All Sprints
              </Button>
            )}
            {canManage && (
              <Button variant="primary" icon={Plus} onClick={openCreateModal}>
                New Sprint
              </Button>
            )}
          </div>
        }
      />

      {!routeSprintId && (
        <div className={pageStyles.kpiGrid4}>
          <GlassPanel padding="md" className={pageStyles.kpiCard}>
            <div className={pageStyles.kpiIconBox}><Zap size={18} /></div>
            <div className={pageStyles.kpiMeta}>
              <span className={pageStyles.kpiLabel}>Active Sprint</span>
              <span className={pageStyles.kpiValue}>{activeSprint ? `${activeSprint.metrics?.progressPct || 0}%` : 'None'}</span>
              <span className={pageStyles.kpiHint}>{activeSprint?.name || 'Start a planned sprint'}</span>
            </div>
          </GlassPanel>
          <GlassPanel padding="md" className={pageStyles.kpiCard}>
            <div className={pageStyles.kpiIconBox}><Layers size={18} /></div>
            <div className={pageStyles.kpiMeta}>
              <span className={pageStyles.kpiLabel}>Planned Sprints</span>
              <span className={pageStyles.kpiValue}>{plannedSprints.length}</span>
              <span className={pageStyles.kpiHint}>Ready for planning</span>
            </div>
          </GlassPanel>
          <GlassPanel padding="md" className={pageStyles.kpiCard}>
            <div className={pageStyles.kpiIconBox}><CheckCircle2 size={18} /></div>
            <div className={pageStyles.kpiMeta}>
              <span className={pageStyles.kpiLabel}>Completed Sprints</span>
              <span className={pageStyles.kpiValue}>{sprints.filter((s) => s.status === 'completed').length}</span>
              <span className={pageStyles.kpiHint}>Historical velocity</span>
            </div>
          </GlassPanel>
          <GlassPanel padding="md" className={pageStyles.kpiCard}>
            <div className={pageStyles.kpiIconBox}><GitBranch size={18} /></div>
            <div className={pageStyles.kpiMeta}>
              <span className={pageStyles.kpiLabel}>Unscheduled Backlog</span>
              <span className={pageStyles.kpiValue}>{backlogIssues.length}</span>
              <span className={pageStyles.kpiHint}>Available to pull into sprints</span>
            </div>
          </GlassPanel>
        </div>
      )}

      {error && <div className={pageStyles.bannerError}>{error}</div>}
      {completionSummary && (
        <div className={pageStyles.bannerSuccess}>
          Sprint <strong>{completionSummary.name}</strong> completed: {completionSummary.completedIssues} / {completionSummary.totalIssues} issues done ({completionSummary.completionRate}%).
          {completionSummary.returnedToBacklog > 0 && ` ${completionSummary.returnedToBacklog} incomplete item(s) returned to backlog.`}
        </div>
      )}

      {loading ? (
        <LoadingState label="Loading project sprints..." />
      ) : displayedSprints.length === 0 ? (
        <EmptyState
          icon={Zap}
          title="No sprints yet"
          description="Create your first sprint to organize backlog items and divide work into small tokens."
          action={
            canManage && (
              <Button variant="primary" icon={Plus} onClick={openCreateModal}>
                Create First Sprint
              </Button>
            )
          }
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {displayedSprints.map((sprint) => {
            const allSprintIssues = sprintIssuesMap[sprint._id] || [];
            const topIssues = allSprintIssues.filter(
              (iss) => !iss.parentIssue || !allSprintIssues.some((p) => p._id === (iss.parentIssue._id || iss.parentIssue))
            );
            const childrenByParent = {};
            for (const iss of allSprintIssues) {
              const pid = iss.parentIssue?._id || iss.parentIssue;
              if (pid) {
                if (!childrenByParent[pid]) childrenByParent[pid] = [];
                childrenByParent[pid].push(iss);
              }
            }

            const total = allSprintIssues.length;
            const done = allSprintIssues.filter((i) => i.status === 'done').length;
            const totalPts = allSprintIssues.reduce((sum, i) => sum + (i.storyPoints || 1), 0);
            const donePts = allSprintIssues.filter((i) => i.status === 'done').reduce((sum, i) => sum + (i.storyPoints || 1), 0);
            const pct = total > 0 ? Math.round((done / total) * 100) : 0;
            const daysLeft = Math.max(0, Math.ceil((new Date(sprint.endDate) - new Date()) / 86400000));

            return (
              <GlassPanel key={sprint._id} padding="md" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <Link
                        to={`/projects/${projectId}/sprints/${sprint._id}`}
                        style={{ fontSize: 'var(--text-lg)', fontWeight: 600 }}
                      >
                        {sprint.name}
                      </Link>
                      <Badge variant={sprint.status === 'active' ? 'contrast' : 'outline'} mono>
                        {sprint.status}
                      </Badge>
                      <Badge variant="neutral" mono>{donePts}/{totalPts} pts</Badge>
                      {sprint.status === 'active' && (
                        <Badge variant="outline" mono>{daysLeft}d left</Badge>
                      )}
                    </div>
                    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', marginTop: 4 }}>
                      {sprint.goal || 'No sprint goal specified'} ·{' '}
                      {new Date(sprint.startDate).toLocaleDateString()} → {new Date(sprint.endDate).toLocaleDateString()}
                    </p>
                  </div>

                  {canManage && (
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {sprint.status !== 'completed' && (
                        <Button size="sm" variant="ghost" icon={Pencil} onClick={() => openEditModal(sprint)}>
                          Edit
                        </Button>
                      )}
                      {sprint.status === 'planned' && (
                        <Button size="sm" variant="primary" icon={Play} onClick={() => handleStart(sprint._id)}>
                          Start Sprint
                        </Button>
                      )}
                      {sprint.status === 'active' && (
                        <Button
                          size="sm"
                          variant="primary"
                          icon={CheckCircle2}
                          onClick={() => {
                            setCompleteTarget(sprint);
                            setIncompleteAction('backlog');
                          }}
                        >
                          Complete Sprint
                        </Button>
                      )}
                      {sprint.status === 'planned' && (
                        <Button size="sm" variant="ghost" icon={Trash2} onClick={() => setDeleteTarget(sprint)} />
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)', marginBottom: 6 }}>
                    <span>{done} of {total} items & tokens completed</span>
                    <span>{pct}%</span>
                  </div>
                  <div className={pageStyles.progressTrack}>
                    <div className={pageStyles.progressFill} style={{ width: `${pct}%` }} />
                  </div>
                </div>

                {sprint.status !== 'completed' && canEditIssues && backlogIssues.length > 0 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Pull from backlog:</span>
                    <select
                      className={pageStyles.select}
                      value=""
                      onChange={(e) => handleAddBacklogIssue(sprint._id, e.target.value)}
                    >
                      <option value="">+ Add backlog issue into {sprint.name}...</option>
                      {backlogIssues.map((bi) => (
                        <option key={bi._id} value={bi._id}>
                          {bi.issueKey} — {bi.title} ({bi.storyPoints || 1}pt)
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {allSprintIssues.length === 0 ? (
                  <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                    No issues in this sprint yet. Pull items from Backlog above or assign from the Backlog page.
                  </p>
                ) : (
                  <div className={pageStyles.tableWrap}>
                    <table className={pageStyles.table}>
                      <thead>
                        <tr>
                          <th>Key</th>
                          <th>Issue & Work Tokens</th>
                          <th>Points</th>
                          <th>Status</th>
                          <th>Assignee</th>
                          <th style={{ textAlign: 'right' }}>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {topIssues.map((iss) => {
                          const childTokens = childrenByParent[iss._id] || [];
                          const isExpanded = expandedParents[iss._id] ?? childTokens.length > 0;
                          const doneSub = childTokens.filter((c) => c.status === 'done').length;

                          return (
                            <Fragment key={iss._id}>
                              <tr>
                                <td><Badge variant="outline" mono>{iss.issueKey}</Badge></td>
                                <td>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                    {childTokens.length > 0 && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedParents((prev) => ({ ...prev, [iss._id]: !isExpanded }))
                                        }
                                        title="Toggle work tokens"
                                      >
                                        {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => setSelectedIssueId(iss._id)}
                                      style={{ fontWeight: 500, textAlign: 'left' }}
                                    >
                                      {iss.title}
                                    </button>
                                    {childTokens.length > 0 && (
                                      <Badge variant="neutral" mono>{doneSub}/{childTokens.length} tokens</Badge>
                                    )}
                                  </div>
                                </td>
                                <td><Badge variant="outline" mono>{iss.storyPoints || 1} pt</Badge></td>
                                <td>
                                  {canEditIssues && sprint.status !== 'completed' ? (
                                    <select
                                      className={pageStyles.select}
                                      style={{ height: 28, fontSize: 11 }}
                                      value={iss.status}
                                      onChange={(e) => handleIssueStatusChange(iss._id, e.target.value)}
                                    >
                                      {Object.entries(STATUS_LABELS).map(([val, lbl]) => (
                                        <option key={val} value={val}>{lbl}</option>
                                      ))}
                                    </select>
                                  ) : (
                                    <Badge variant="neutral" mono>{STATUS_LABELS[iss.status] || iss.status}</Badge>
                                  )}
                                </td>
                                <td>{iss.assignee?.name || 'Unassigned'}</td>
                                <td style={{ textAlign: 'right' }}>
                                  <div style={{ display: 'inline-flex', gap: 6 }}>
                                    {canEditIssues && sprint.status !== 'completed' && (
                                      <>
                                        <Button
                                          size="sm"
                                          variant="secondary"
                                          icon={GitBranch}
                                          onClick={() => {
                                            setDivideTarget(iss);
                                            setDivideText('');
                                            setDivideAssignee('');
                                            setDividePoints(1);
                                            setFormError('');
                                          }}
                                        >
                                          Divide
                                        </Button>
                                        <Button
                                          size="sm"
                                          variant="ghost"
                                          onClick={() => handleRemoveIssue(sprint._id, iss._id)}
                                        >
                                          To Backlog
                                        </Button>
                                      </>
                                    )}
                                  </div>
                                </td>
                              </tr>

                              {isExpanded &&
                                childTokens.map((tok) => (
                                  <tr key={tok._id} style={{ background: 'var(--bg-hover)' }}>
                                    <td style={{ paddingLeft: 28 }}>
                                      <Badge variant="neutral" mono>↳ {tok.issueKey}</Badge>
                                    </td>
                                    <td>
                                      <button
                                        type="button"
                                        onClick={() => setSelectedIssueId(tok._id)}
                                        style={{ fontSize: 12, textAlign: 'left', textDecoration: tok.status === 'done' ? 'line-through' : 'none' }}
                                      >
                                        {tok.title}
                                      </button>
                                    </td>
                                    <td><Badge variant="outline" mono>{tok.storyPoints || 1} pt</Badge></td>
                                    <td>
                                      {canEditIssues && sprint.status !== 'completed' ? (
                                        <select
                                          className={pageStyles.select}
                                          style={{ height: 26, fontSize: 11 }}
                                          value={tok.status}
                                          onChange={(e) => handleIssueStatusChange(tok._id, e.target.value)}
                                        >
                                          {Object.entries(STATUS_LABELS).map(([val, lbl]) => (
                                            <option key={val} value={val}>{lbl}</option>
                                          ))}
                                        </select>
                                      ) : (
                                        <Badge variant="neutral" mono>{STATUS_LABELS[tok.status] || tok.status}</Badge>
                                      )}
                                    </td>
                                    <td style={{ fontSize: 11 }}>{tok.assignee?.name || 'Unassigned'}</td>
                                    <td style={{ textAlign: 'right', fontSize: 11, color: 'var(--text-muted)' }}>
                                      Token
                                    </td>
                                  </tr>
                                ))}
                            </Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </GlassPanel>
            );
          })}
        </div>
      )}

      {showModal && (
        <div className={modalStyles.overlay} onClick={() => setShowModal(false)}>
          <div className={modalStyles.modalShell} onClick={(e) => e.stopPropagation()}>
            <GlassPanel elevated padding="lg" className={modalStyles.modal}>
              <div className={modalStyles.modalHead}>
                <h2 className={modalStyles.modalTitle}>{editingSprint ? 'Edit Sprint' : 'Create Sprint'}</h2>
              </div>
              <form onSubmit={handleSaveSprint} className={modalStyles.form}>
                <div className={modalStyles.field}>
                  <label className={modalStyles.label}>Sprint Name *</label>
                  <input className={modalStyles.input} value={name} onChange={(e) => setName(e.target.value)} placeholder="Sprint 1 — Core API" autoFocus />
                </div>
                <div className={modalStyles.fieldRow}>
                  <div className={modalStyles.field}>
                    <label className={modalStyles.label}>Start Date *</label>
                    <input type="date" className={modalStyles.input} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                  </div>
                  <div className={modalStyles.field}>
                    <label className={modalStyles.label}>End Date *</label>
                    <input type="date" className={modalStyles.input} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
                  </div>
                </div>
                <div className={modalStyles.field}>
                  <label className={modalStyles.label}>Sprint Goal</label>
                  <textarea className={modalStyles.textarea} value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="Key milestone for this sprint cycle..." />
                </div>
                {formError && <span className={modalStyles.error}>{formError}</span>}
                <div className={modalStyles.actions}>
                  <Button type="button" variant="ghost" onClick={() => setShowModal(false)}>Cancel</Button>
                  <Button type="submit" variant="primary" disabled={saving}>
                    {saving ? 'Saving...' : editingSprint ? 'Save Sprint' : 'Create Sprint'}
                  </Button>
                </div>
              </form>
            </GlassPanel>
          </div>
        </div>
      )}

      {divideTarget && (
        <div className={modalStyles.overlay} onClick={() => setDivideTarget(null)}>
          <div className={modalStyles.modalShell} onClick={(e) => e.stopPropagation()}>
            <GlassPanel elevated padding="lg" className={modalStyles.modal}>
              <div className={modalStyles.modalHead}>
                <h2 className={modalStyles.modalTitle}>Divide {divideTarget.issueKey} into Work Tokens</h2>
              </div>
              <form onSubmit={handleDivideSubmit} className={modalStyles.form}>
                <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  Break <strong>&ldquo;{divideTarget.title}&rdquo;</strong> into small assignable tasks inside the same sprint. Enter one token per line:
                </p>
                <div className={modalStyles.field}>
                  <label className={modalStyles.label}>Work Tokens (one per line) *</label>
                  <textarea
                    className={modalStyles.textarea}
                    rows={4}
                    value={divideText}
                    onChange={(e) => setDivideText(e.target.value)}
                    placeholder={'Create database schema\nBuild API controller\nAdd UI component\nWrite tests'}
                    autoFocus
                  />
                </div>
                <div className={modalStyles.fieldRow}>
                  <div className={modalStyles.field}>
                    <label className={modalStyles.label}>Default Assignee</label>
                    <select className={modalStyles.select} value={divideAssignee} onChange={(e) => setDivideAssignee(e.target.value)}>
                      <option value="">Unassigned</option>
                      {members.map((m) => (
                        <option key={m.user._id} value={m.user._id}>{m.user.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className={modalStyles.field}>
                    <label className={modalStyles.label}>Points per Token</label>
                    <input type="number" min={0} max={20} className={modalStyles.input} value={dividePoints} onChange={(e) => setDividePoints(e.target.value)} />
                  </div>
                </div>
                {formError && <span className={modalStyles.error}>{formError}</span>}
                <div className={modalStyles.actions}>
                  <Button type="button" variant="ghost" onClick={() => setDivideTarget(null)}>Cancel</Button>
                  <Button type="submit" variant="primary" disabled={saving}>
                    {saving ? 'Creating...' : 'Create Work Tokens'}
                  </Button>
                </div>
              </form>
            </GlassPanel>
          </div>
        </div>
      )}

      {completeTarget && (
        <div className={modalStyles.overlay} onClick={() => setCompleteTarget(null)}>
          <div className={modalStyles.modalShell} onClick={(e) => e.stopPropagation()}>
            <GlassPanel elevated padding="lg" className={modalStyles.modal}>
              <div className={modalStyles.modalHead}>
                <h2 className={modalStyles.modalTitle}>Complete {completeTarget.name}</h2>
              </div>
              <form onSubmit={handleCompleteConfirm} className={modalStyles.form}>
                <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  Choose what happens to any incomplete issues in this sprint:
                </p>
                <div className={modalStyles.field}>
                  <label className={modalStyles.label}>Move incomplete items to</label>
                  <select className={modalStyles.select} value={incompleteAction} onChange={(e) => setIncompleteAction(e.target.value)}>
                    <option value="backlog">Return to Project Backlog</option>
                    {plannedSprints.map((ps) => (
                      <option key={ps._id} value={ps._id}>Move to {ps.name}</option>
                    ))}
                  </select>
                </div>
                <div className={modalStyles.actions}>
                  <Button type="button" variant="ghost" onClick={() => setCompleteTarget(null)}>Cancel</Button>
                  <Button type="submit" variant="primary" disabled={saving}>
                    {saving ? 'Completing...' : 'Complete Sprint'}
                  </Button>
                </div>
              </form>
            </GlassPanel>
          </div>
        </div>
      )}

      {deleteTarget && (
        <ConfirmModal
          title="Delete Planned Sprint"
          message={`Delete "${deleteTarget.name}"? Assigned issues will move back to the backlog.`}
          confirmLabel="Delete Sprint"
          loading={saving}
          onConfirm={handleDeleteSprint}
          onClose={() => setDeleteTarget(null)}
        />
      )}

      {selectedIssueId && (
        <IssueDetailModal
          issueId={selectedIssueId}
          sprints={sprints}
          onClose={() => setSelectedIssueId(null)}
          onUpdated={() => {
            loadSprints();
            refreshWorkspaceMeta(projectId);
          }}
          onDeleted={() => {
            loadSprints();
            refreshWorkspaceMeta(projectId);
          }}
        />
      )}
    </div>
  );
};
