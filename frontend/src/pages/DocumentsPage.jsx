import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Download, ExternalLink, FileText, Paperclip, Plus, Search, Trash2, Upload } from 'lucide-react';
import { useWorkspace } from '../hooks/useWorkspace';
import { documentService } from '../services/documentService';
import { attachmentService } from '../services/attachmentService';
import { PageHeader } from '../components/common/PageHeader';
import { GlassPanel } from '../components/ui/GlassPanel';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { EmptyState, LoadingState } from '../components/common/StateViews';
import { ConfirmModal } from '../components/common/ConfirmModal';
import modalStyles from '../components/dashboard/ModalOverlay.module.css';
import pageStyles from './WorkspacePages.module.css';

export const DocumentsPage = () => {
  const { projectId: routeProjectId } = useParams();
  const { currentProject, activeRole } = useWorkspace();
  const projectId = routeProjectId || currentProject?._id || '';
  const canEdit = ['project_lead', 'project_manager', 'developer', 'tester'].includes(activeRole);

  const [docs, setDocs] = useState([]);
  const [attachments, setAttachments] = useState([]);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('spec');
  const [externalUrl, setExternalUrl] = useState('');
  const [content, setContent] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadDocs = useCallback(async () => {
    if (!projectId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [docList, attList] = await Promise.all([
        documentService.list({ projectId, category: categoryFilter || undefined }),
        attachmentService.listByProject(projectId).catch(() => []),
      ]);
      setDocs(docList);
      setAttachments(attList);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [projectId, categoryFilter]);

  useEffect(() => {
    loadDocs();
  }, [loadDocs]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Document title is required');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      await documentService.create({
        title: title.trim(),
        category,
        projectId,
        externalUrl: externalUrl.trim(),
        content: content.trim(),
      });
      setModalOpen(false);
      setTitle('');
      setContent('');
      setExternalUrl('');
      await loadDocs();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleUploadFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !projectId) return;
    setUploading(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('file', file);
      await attachmentService.upload(projectId, formData);
      await loadDocs();
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      if (deleteTarget.kind === 'attachment') {
        await attachmentService.remove(deleteTarget.item._id);
      } else {
        await documentService.remove(deleteTarget.item._id);
      }
      setDeleteTarget(null);
      await loadDocs();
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
        <PageHeader eyebrow="Documents" title="Documents & Attachments" />
        <EmptyState icon={FileText} title="No project selected" description="Open a project to view its documents and file attachments." />
      </div>
    );
  }

  const filtered = docs.filter((d) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return d.title.toLowerCase().includes(q) || (d.content && d.content.toLowerCase().includes(q));
  });

  return (
    <div className={pageStyles.page}>
      <PageHeader
        eyebrow={currentProject ? `${currentProject.key} · Docs` : 'Documents'}
        title="Documents & Attachments"
        subtitle="Project technical specifications, design notes, and uploaded file attachments."
        actions={
          canEdit && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <label style={{ display: 'inline-flex' }}>
                <input type="file" hidden onChange={handleUploadFile} disabled={uploading} />
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '8px 14px',
                    borderRadius: 'var(--radius-pill)',
                    border: '1px solid var(--border-default)',
                    background: 'var(--bg-surface-1)',
                    fontSize: 'var(--text-xs)',
                    fontWeight: 500,
                    cursor: 'pointer',
                  }}
                >
                  <Upload size={14} /> {uploading ? 'Uploading...' : 'Upload File'}
                </span>
              </label>
              <Button variant="primary" icon={Plus} onClick={() => setModalOpen(true)}>
                New Document
              </Button>
            </div>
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
                placeholder="Search documents..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select className={pageStyles.select} value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
              <option value="">All Categories</option>
              <option value="spec">Specification</option>
              <option value="design">Design Doc</option>
              <option value="runbook">Runbook</option>
              <option value="meeting">Meeting Notes</option>
              <option value="attachment">Attachment / Link</option>
            </select>
          </div>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {filtered.length} docs · {attachments.length} files
          </span>
        </div>
      </GlassPanel>

      {error && <div className={pageStyles.bannerError}>{error}</div>}

      {loading ? (
        <LoadingState label="Loading project documents..." />
      ) : filtered.length === 0 && attachments.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No documents or attachments yet"
          description="Create architecture notes, sprint specs, or upload files for this project."
          action={
            canEdit && (
              <Button variant="primary" icon={Plus} onClick={() => setModalOpen(true)}>
                Create Document
              </Button>
            )
          }
        />
      ) : (
        <>
          {filtered.length > 0 && (
            <div className={pageStyles.grid3}>
              {filtered.map((doc) => (
                <GlassPanel key={doc._id} padding="md" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <Badge variant="outline" mono>{doc.category}</Badge>
                    {doc.project?.key && <Badge variant="neutral">{doc.project.key}</Badge>}
                  </div>
                  <h3 style={{ fontSize: 'var(--text-base)', fontWeight: 600 }}>{doc.title}</h3>
                  <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', flex: 1, whiteSpace: 'pre-wrap' }}>
                    {doc.content || 'No notes provided.'}
                  </p>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 8, borderTop: '1px solid var(--border-subtle)' }}>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      By {doc.createdBy?.name || 'Member'}
                    </span>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {doc.externalUrl && (
                        <a
                          href={doc.externalUrl}
                          target="_blank"
                          rel="noreferrer"
                          style={{ fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 500 }}
                        >
                          Open <ExternalLink size={11} />
                        </a>
                      )}
                      <Button size="sm" variant="ghost" icon={Trash2} onClick={() => setDeleteTarget({ kind: 'doc', item: doc })} />
                    </div>
                  </div>
                </GlassPanel>
              ))}
            </div>
          )}

          {attachments.length > 0 && (
            <GlassPanel padding="md">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                <Paperclip size={16} />
                <h2 style={{ fontSize: 'var(--text-base)', fontWeight: 600 }}>Project File Attachments ({attachments.length})</h2>
              </div>
              <div className={pageStyles.tableWrap}>
                <table className={pageStyles.table}>
                  <thead>
                    <tr>
                      <th>File Name</th>
                      <th>Issue</th>
                      <th>Size</th>
                      <th>Uploaded By</th>
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {attachments.map((att) => (
                      <tr key={att._id}>
                        <td><strong>{att.originalName}</strong></td>
                        <td>{att.issue ? <Badge variant="outline" mono>{att.issue.issueKey}</Badge> : 'Project-wide'}</td>
                        <td>{Math.max(1, Math.round((att.size || 0) / 1024))} KB</td>
                        <td>{att.uploadedBy?.name || 'Member'}</td>
                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: 6 }}>
                            <Button
                              size="sm"
                              variant="ghost"
                              icon={Download}
                              onClick={() => attachmentService.download(att._id, att.originalName)}
                            >
                              Download
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              icon={Trash2}
                              onClick={() => setDeleteTarget({ kind: 'attachment', item: att })}
                            />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </GlassPanel>
          )}
        </>
      )}

      {modalOpen && (
        <div className={modalStyles.overlay} onClick={() => setModalOpen(false)}>
          <div className={modalStyles.modalShell} onClick={(e) => e.stopPropagation()}>
            <GlassPanel elevated padding="lg" className={modalStyles.modal}>
              <div className={modalStyles.modalHead}>
                <h2 className={modalStyles.modalTitle}>Add Project Document</h2>
              </div>
              <form onSubmit={handleCreate} className={modalStyles.form}>
                <div className={modalStyles.field}>
                  <label className={modalStyles.label}>Title *</label>
                  <input className={modalStyles.input} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Architecture Spec v1" autoFocus />
                </div>
                <div className={modalStyles.field}>
                  <label className={modalStyles.label}>Category</label>
                  <select className={modalStyles.select} value={category} onChange={(e) => setCategory(e.target.value)}>
                    <option value="spec">Specification</option>
                    <option value="design">Design Doc</option>
                    <option value="runbook">Runbook</option>
                    <option value="meeting">Meeting Notes</option>
                    <option value="attachment">Attachment / Link</option>
                  </select>
                </div>
                <div className={modalStyles.field}>
                  <label className={modalStyles.label}>External Link / URL (Optional)</label>
                  <input type="url" className={modalStyles.input} value={externalUrl} onChange={(e) => setExternalUrl(e.target.value)} placeholder="https://..." />
                </div>
                <div className={modalStyles.field}>
                  <label className={modalStyles.label}>Content / Notes</label>
                  <textarea className={modalStyles.textarea} value={content} onChange={(e) => setContent(e.target.value)} rows={4} placeholder="Write technical notes or documentation..." />
                </div>
                {formError && <span className={modalStyles.error}>{formError}</span>}
                <div className={modalStyles.actions}>
                  <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>Cancel</Button>
                  <Button type="submit" variant="primary" disabled={saving}>{saving ? 'Saving...' : 'Save Document'}</Button>
                </div>
              </form>
            </GlassPanel>
          </div>
        </div>
      )}

      {deleteTarget && (
        <ConfirmModal
          title={deleteTarget.kind === 'attachment' ? 'Delete Attachment' : 'Delete Document'}
          message={`Delete "${deleteTarget.item.title || deleteTarget.item.originalName}" permanently?`}
          confirmLabel="Delete"
          loading={saving}
          onConfirm={handleDelete}
          onClose={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
};
