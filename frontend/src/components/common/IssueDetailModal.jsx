import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Activity,
  GitBranch,
  MessageSquare,
  Paperclip,
  Pencil,
  Plus,
  Send,
  Trash2,
  Upload,
  X,
  Download,
} from 'lucide-react';
import { GlassPanel } from '../ui/GlassPanel';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { ConfirmModal } from './ConfirmModal';
import { issueService } from '../../services/issueService';
import { commentService } from '../../services/commentService';
import { projectService } from '../../services/projectService';
import { sprintService } from '../../services/sprintService';
import { attachmentService } from '../../services/attachmentService';
import { useAuth } from '../../hooks/useAuth';
import { useWorkspace } from '../../hooks/useWorkspace';
import styles from './IssueDetailModal.module.css';

const STATUS_OPTIONS = [
  { value: 'todo', label: 'To Do' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'in_review', label: 'In Review' },
  { value: 'testing', label: 'Testing' },
  { value: 'done', label: 'Done' },
  { value: 'blocked', label: 'Blocked' },
];

export const IssueDetailModal = ({
  issueId: initialIssueId,
  sprints: propSprints = [],
  onClose,
  onUpdated,
  onDeleted,
}) => {
  const { user } = useAuth();
  const { members: contextMembers, projects } = useWorkspace();

  const [activeIssueId, setActiveIssueId] = useState(initialIssueId);
  const [issue, setIssue] = useState(null);
  const [subtasks, setSubtasks] = useState([]);
  const [comments, setComments] = useState([]);
  const [activity, setActivity] = useState([]);
  const [attachments, setAttachments] = useState([]);
  const [projectMembers, setProjectMembers] = useState(contextMembers || []);
  const [projectSprints, setProjectSprints] = useState(propSprints || []);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Editable fields
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState('todo');
  const [priority, setPriority] = useState('medium');
  const [type, setType] = useState('task');
  const [assignee, setAssignee] = useState('');
  const [sprintId, setSprintId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [storyPoints, setStoryPoints] = useState(1);

  // Divide Work / Tokens
  const [tokenMode, setTokenMode] = useState('single'); // 'single' | 'batch'
  const [tokenTitle, setTokenTitle] = useState('');
  const [tokenAssignee, setTokenAssignee] = useState('');
  const [tokenPoints, setTokenPoints] = useState(1);
  const [batchLines, setBatchLines] = useState('');
  const [addingTokens, setAddingTokens] = useState(false);

  // Comments & Attachments
  const [commentText, setCommentText] = useState('');
  const [editingCommentId, setEditingCommentId] = useState(null);
  const [editingCommentText, setEditingCommentText] = useState('');
  const [uploadingFile, setUploadingFile] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setActiveIssueId(initialIssueId);
  }, [initialIssueId]);

  const loadDetails = useCallback(async () => {
    if (!activeIssueId) return;
    setLoading(true);
    setError('');
    try {
      const data = await issueService.getById(activeIssueId);
      const iss = data.issue;
      setIssue(iss);
      setSubtasks(data.subtasks || []);
      setComments(data.comments || []);
      setActivity(data.activity || []);
      setAttachments(data.attachments || []);
      setTitle(iss.title || '');
      setDescription(iss.description || '');
      setStatus(iss.status || 'todo');
      setPriority(iss.priority || 'medium');
      setType(iss.type || 'task');
      setAssignee(iss.assignee?._id || '');
      setSprintId(iss.sprint?._id || '');
      setDueDate(iss.dueDate ? iss.dueDate.slice(0, 10) : '');
      setStoryPoints(iss.storyPoints ?? 1);

      const pid = iss.project?._id || iss.project;
      if (pid) {
        const [mList, sList] = await Promise.all([
          projectService.getMembers(pid).catch(() => contextMembers || []),
          sprintService.listByProject(pid).catch(() => propSprints || []),
        ]);
        setProjectMembers(mList);
        setProjectSprints(sList);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [activeIssueId, contextMembers, propSprints]);

  useEffect(() => {
    if (activeIssueId) loadDetails();
  }, [activeIssueId, loadDetails]);

  const handleSave = async () => {
    if (!title.trim()) {
      setError('Title cannot be empty');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const updated = await issueService.update(activeIssueId, {
        title: title.trim(),
        description,
        status,
        priority,
        type,
        assignee: assignee || null,
        sprintId: sprintId || null,
        dueDate: dueDate || null,
        storyPoints: Number(storyPoints) || 0,
      });
      setIssue(updated);
      await loadDetails();
      onUpdated?.(updated);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateTokens = async (e) => {
    e.preventDefault();
    setError('');
    const tokens =
      tokenMode === 'batch'
        ? batchLines
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter((line) => line.length >= 2)
            .map((line) => ({
              title: line,
              assignee: tokenAssignee || undefined,
              storyPoints: Number(tokenPoints) || 1,
            }))
        : tokenTitle.trim().length >= 2
          ? [{ title: tokenTitle.trim(), assignee: tokenAssignee || undefined, storyPoints: Number(tokenPoints) || 1 }]
          : [];

    if (tokens.length === 0) {
      setError('Enter at least one work token title (min 2 characters)');
      return;
    }

    setAddingTokens(true);
    try {
      await issueService.createSubtasks(activeIssueId, { tokens });
      setTokenTitle('');
      setBatchLines('');
      await loadDetails();
      onUpdated?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setAddingTokens(false);
    }
  };

  const handleSubtaskStatus = async (subId, nextStatus) => {
    try {
      await issueService.changeStatus(subId, nextStatus);
      await loadDetails();
      onUpdated?.();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleUploadAttachment = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !issue) return;
    const pid = issue.project?._id || issue.project;
    setUploadingFile(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('issueId', issue._id);
      await attachmentService.upload(pid, formData);
      await loadDetails();
    } catch (err) {
      setError(err.message);
    } finally {
      setUploadingFile(false);
      e.target.value = '';
    }
  };

  const handleDeleteAttachment = async (attId) => {
    try {
      await attachmentService.remove(attId);
      setAttachments((prev) => prev.filter((a) => a._id !== attId));
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    try {
      const c = await commentService.add(activeIssueId, commentText.trim());
      setComments((prev) => [...prev, c]);
      setCommentText('');
      await loadDetails();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSaveEditComment = async (id) => {
    if (!editingCommentText.trim()) return;
    try {
      const updated = await commentService.update(id, editingCommentText.trim());
      setComments((prev) => prev.map((c) => (c._id === id ? updated : c)));
      setEditingCommentId(null);
      setEditingCommentText('');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteComment = async (id) => {
    try {
      await commentService.remove(id);
      setComments((prev) => prev.filter((c) => c._id !== id));
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteIssue = async () => {
    setSaving(true);
    try {
      await issueService.remove(activeIssueId);
      onDeleted?.(activeIssueId);
      onClose();
    } catch (err) {
      setError(err.message);
      setConfirmDelete(false);
    } finally {
      setSaving(false);
    }
  };

  const currentUserId = user?.id || user?._id;
  const projectName =
    issue?.project?.name || projects.find((p) => p._id === issue?.project)?.name || 'Project';

  const doneTokens = subtasks.filter((s) => s.status === 'done').length;
  const tokenProgress = subtasks.length > 0 ? Math.round((doneTokens / subtasks.length) * 100) : 0;

  return (
    <motion.div
      className={styles.overlay}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        className={styles.modalShell}
        initial={{ opacity: 0, y: 20, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.98 }}
        onClick={(e) => e.stopPropagation()}
      >
        <GlassPanel elevated padding="lg" className={styles.modal}>
          <div className={styles.head}>
            <div className={styles.headLeft}>
              <span className={styles.keyBadge}>{issue?.issueKey || 'ISSUE'}</span>
              <Badge variant="outline" mono>{projectName}</Badge>
              {issue?.parentIssue && (
                <button
                  type="button"
                  onClick={() => setActiveIssueId(issue.parentIssue._id || issue.parentIssue)}
                  style={{ fontSize: 11, fontWeight: 600, textDecoration: 'underline' }}
                  title="Open parent issue"
                >
                  ↳ {issue.parentIssue.issueKey}: {issue.parentIssue.title}
                </button>
              )}
              {issue?.reporter?.name && (
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  Reported by {issue.reporter.name}
                </span>
              )}
            </div>
            <button type="button" onClick={onClose} className={styles.closeBtn} aria-label="Close">
              <X size={16} />
            </button>
          </div>

          {error && <div className={styles.error}>{error}</div>}

          {loading ? (
            <p style={{ padding: 24, fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
              Loading issue details...
            </p>
          ) : (
            <div className={styles.bodyGrid}>
              <div className={styles.mainCol}>
                <div className={styles.metaRow}>
                  <label className={styles.label}>Title</label>
                  <input
                    className={styles.titleInput}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </div>

                <div className={styles.metaRow}>
                  <label className={styles.label}>Description</label>
                  <textarea
                    className={styles.descTextarea}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Add technical details, acceptance criteria, or reproduction steps..."
                  />
                </div>

                {/* Divide Work into Small Tokens / Sub-tasks */}
                <div className={styles.metaCard}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <div className={styles.sectionTitle}>
                      <GitBranch size={14} />
                      <span>Work Tokens / Sub-tasks ({doneTokens}/{subtasks.length})</span>
                    </div>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <Badge variant="outline" mono>{tokenProgress}%</Badge>
                      <button
                        type="button"
                        onClick={() => setTokenMode((m) => (m === 'single' ? 'batch' : 'single'))}
                        style={{ fontSize: 11, fontWeight: 600, textDecoration: 'underline' }}
                      >
                        {tokenMode === 'single' ? 'Batch split' : 'Single token'}
                      </button>
                    </div>
                  </div>

                  {subtasks.length > 0 && (
                    <div style={{ width: '100%', height: 5, borderRadius: 99, background: 'var(--bg-surface-2)', overflow: 'hidden' }}>
                      <div style={{ width: `${tokenProgress}%`, height: '100%', background: 'var(--accent-solid)' }} />
                    </div>
                  )}

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {subtasks.map((sub) => (
                      <div
                        key={sub._id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          padding: '6px 8px',
                          borderRadius: 'var(--radius-sm)',
                          background: 'var(--bg-surface-2)',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => setActiveIssueId(sub._id)}
                          style={{ textAlign: 'left', flex: 1, minWidth: 0, fontSize: 12 }}
                        >
                          <strong style={{ fontFamily: 'var(--font-mono)', fontSize: 10, marginRight: 6 }}>
                            {sub.issueKey}
                          </strong>
                          <span style={{ textDecoration: sub.status === 'done' ? 'line-through' : 'none' }}>
                            {sub.title}
                          </span>
                        </button>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                          <Badge variant="neutral" mono>{sub.storyPoints || 1}pt</Badge>
                          {sub.assignee?.name && (
                            <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                              {sub.assignee.name.split(' ')[0]}
                            </span>
                          )}
                          <select
                            className={styles.select}
                            style={{ width: 106, height: 26, fontSize: 11 }}
                            value={sub.status}
                            onChange={(e) => handleSubtaskStatus(sub._id, e.target.value)}
                          >
                            {STATUS_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>{opt.label}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>

                  <form onSubmit={handleCreateTokens} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {tokenMode === 'single' ? (
                      <input
                        className={styles.input}
                        value={tokenTitle}
                        onChange={(e) => setTokenTitle(e.target.value)}
                        placeholder="Add small work token (e.g. Build API route, Write unit test)..."
                      />
                    ) : (
                      <textarea
                        className={styles.descTextarea}
                        style={{ minHeight: 68, fontSize: 12 }}
                        value={batchLines}
                        onChange={(e) => setBatchLines(e.target.value)}
                        placeholder={'One small token per line to divide work:\nDesign schema\nCreate API endpoint\nConnect UI state'}
                      />
                    )}
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <select
                        className={styles.select}
                        style={{ flex: 1, minWidth: 130 }}
                        value={tokenAssignee}
                        onChange={(e) => setTokenAssignee(e.target.value)}
                      >
                        <option value="">Unassigned</option>
                        {projectMembers.map((m) => (
                          <option key={m.user._id} value={m.user._id}>{m.user.name}</option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={0}
                        max={20}
                        className={styles.input}
                        style={{ width: 76 }}
                        value={tokenPoints}
                        onChange={(e) => setTokenPoints(e.target.value)}
                        title="Story points per token"
                      />
                      <Button type="submit" size="sm" variant="secondary" icon={Plus} disabled={addingTokens}>
                        {addingTokens ? 'Adding...' : tokenMode === 'batch' ? 'Divide into Tokens' : 'Add Token'}
                      </Button>
                    </div>
                  </form>
                </div>

                {/* Attachments */}
                <div className={styles.metaCard}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div className={styles.sectionTitle}>
                      <Paperclip size={14} />
                      <span>Attachments ({attachments.length})</span>
                    </div>
                    <label style={{ cursor: 'pointer', fontSize: 11, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Upload size={12} /> {uploadingFile ? 'Uploading...' : 'Upload file'}
                      <input type="file" hidden onChange={handleUploadAttachment} disabled={uploadingFile} />
                    </label>
                  </div>
                  {attachments.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {attachments.map((att) => (
                        <div
                          key={att._id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 8,
                            fontSize: 12,
                            padding: '6px 8px',
                            borderRadius: 'var(--radius-sm)',
                            background: 'var(--bg-surface-2)',
                          }}
                        >
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {att.originalName}
                          </span>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              type="button"
                              onClick={() => attachmentService.download(att._id, att.originalName)}
                              title="Download"
                            >
                              <Download size={12} />
                            </button>
                            <button type="button" onClick={() => handleDeleteAttachment(att._id)} title="Delete">
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className={styles.metaRow}>
                  <div className={styles.sectionTitle}>
                    <MessageSquare size={14} />
                    <span>Comments ({comments.length})</span>
                  </div>
                  <div className={styles.commentList}>
                    {comments.length === 0 ? (
                      <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        No comments yet. Mention teammates with @name.
                      </span>
                    ) : (
                      comments.map((c) => {
                        const isAuthor = (c.author?._id || c.author) === currentUserId;
                        return (
                          <div key={c._id} className={styles.commentCard}>
                            <div className={styles.commentHead}>
                              <span className={styles.commentAuthor}>{c.author?.name || 'User'}</span>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <span className={styles.commentTime}>
                                  {new Date(c.createdAt).toLocaleString()}
                                </span>
                                {isAuthor && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingCommentId(c._id);
                                      setEditingCommentText(c.body);
                                    }}
                                    title="Edit comment"
                                  >
                                    <Pencil size={11} />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleDeleteComment(c._id)}
                                  title="Delete comment"
                                >
                                  <Trash2 size={11} />
                                </button>
                              </div>
                            </div>
                            {editingCommentId === c._id ? (
                              <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                                <input
                                  className={styles.input}
                                  value={editingCommentText}
                                  onChange={(e) => setEditingCommentText(e.target.value)}
                                />
                                <Button size="sm" variant="primary" onClick={() => handleSaveEditComment(c._id)}>
                                  Save
                                </Button>
                              </div>
                            ) : (
                              <p className={styles.commentBody}>{c.body}</p>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                  <form onSubmit={handleAddComment} className={styles.commentForm}>
                    <input
                      className={styles.input}
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      placeholder="Write a comment... (use @name to mention)"
                    />
                    <Button type="submit" size="sm" variant="primary" icon={Send}>
                      Send
                    </Button>
                  </form>
                </div>
              </div>

              <div className={styles.sideCol}>
                <div className={styles.metaCard}>
                  <div className={styles.metaRow}>
                    <label className={styles.label}>Status</label>
                    <select className={styles.select} value={status} onChange={(e) => setStatus(e.target.value)}>
                      {STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  </div>

                  <div className={styles.metaRow}>
                    <label className={styles.label}>Priority</label>
                    <select className={styles.select} value={priority} onChange={(e) => setPriority(e.target.value)}>
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                      <option value="critical">Critical</option>
                    </select>
                  </div>

                  <div className={styles.metaRow}>
                    <label className={styles.label}>Issue Type</label>
                    <select className={styles.select} value={type} onChange={(e) => setType(e.target.value)}>
                      <option value="task">Task</option>
                      <option value="bug">Bug</option>
                      <option value="story">Story</option>
                      <option value="epic">Epic</option>
                    </select>
                  </div>

                  <div className={styles.metaRow}>
                    <label className={styles.label}>Assignee</label>
                    <select className={styles.select} value={assignee} onChange={(e) => setAssignee(e.target.value)}>
                      <option value="">Unassigned</option>
                      {projectMembers.map((m) => (
                        <option key={m.user._id} value={m.user._id}>
                          {m.user.name} ({m.role.replace('_', ' ')})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className={styles.metaRow}>
                    <label className={styles.label}>Sprint</label>
                    <select className={styles.select} value={sprintId} onChange={(e) => setSprintId(e.target.value)}>
                      <option value="">Backlog (Unscheduled)</option>
                      {projectSprints.map((s) => (
                        <option key={s._id} value={s._id}>
                          {s.name} ({s.status})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <div className={styles.metaRow}>
                      <label className={styles.label}>Story Points</label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        className={styles.input}
                        value={storyPoints}
                        onChange={(e) => setStoryPoints(e.target.value)}
                      />
                    </div>
                    <div className={styles.metaRow}>
                      <label className={styles.label}>Due Date</label>
                      <input
                        type="date"
                        className={styles.input}
                        value={dueDate}
                        onChange={(e) => setDueDate(e.target.value)}
                      />
                    </div>
                  </div>
                </div>

                <div className={styles.metaCard}>
                  <div className={styles.sectionTitle}>
                    <Activity size={14} />
                    <span>Activity History</span>
                  </div>
                  <div className={styles.activityList}>
                    {activity.length === 0 ? (
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>No history logged yet.</span>
                    ) : (
                      activity.map((act) => (
                        <div key={act._id} className={styles.activityItem}>
                          <strong>{act.actor?.name || 'Member'}</strong> · {act.action.replace('.', ' ')}
                          <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                            {new Date(act.createdAt).toLocaleString()}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className={styles.foot}>
            <Button variant="ghost" icon={Trash2} onClick={() => setConfirmDelete(true)} disabled={saving}>
              Delete Issue
            </Button>
            <div style={{ display: 'flex', gap: 8 }}>
              <Button variant="secondary" onClick={onClose} disabled={saving}>
                Close
              </Button>
              <Button variant="primary" onClick={handleSave} disabled={saving || loading}>
                {saving ? 'Saving...' : 'Save Changes'}
              </Button>
            </div>
          </div>
        </GlassPanel>
      </motion.div>

      {confirmDelete && (
        <ConfirmModal
          title="Delete Issue"
          message={`Permanently delete ${issue?.issueKey} "${issue?.title}" and all its comments?`}
          confirmLabel="Delete Issue"
          loading={saving}
          onConfirm={handleDeleteIssue}
          onClose={() => setConfirmDelete(false)}
        />
      )}
    </motion.div>
  );
};
