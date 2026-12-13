import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, BarChart3, CheckCircle2, Clock, Layers } from 'lucide-react';
import { useWorkspace } from '../hooks/useWorkspace';
import { analyticsService } from '../services/analyticsService';
import { sprintService } from '../services/sprintService';
import { PageHeader } from '../components/common/PageHeader';
import { GlassPanel } from '../components/ui/GlassPanel';
import { Badge } from '../components/ui/Badge';
import { EmptyState, ErrorState, LoadingState } from '../components/common/StateViews';
import pageStyles from './WorkspacePages.module.css';

export const ReportsPage = () => {
  const { projectId: routeProjectId } = useParams();
  const { currentProject, members } = useWorkspace();
  const projectId = routeProjectId || currentProject?._id || '';

  const [data, setData] = useState(null);
  const [sprints, setSprints] = useState([]);
  const [sprintId, setSprintId] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAnalytics = useCallback(async () => {
    if (!projectId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [res, sprintList] = await Promise.all([
        analyticsService.getProject(projectId, {
          sprintId: sprintId || undefined,
          assigneeId: assigneeId || undefined,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
        }),
        sprintService.listByProject(projectId).catch(() => []),
      ]);
      setData(res);
      setSprints(sprintList);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [projectId, sprintId, assigneeId, startDate, endDate]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  if (!projectId) {
    return (
      <div className={pageStyles.page}>
        <PageHeader eyebrow="Reports" title="Reports & Analytics" />
        <EmptyState icon={BarChart3} title="No project selected" description="Open a project to view real-time MongoDB reports and sprint analytics." />
      </div>
    );
  }

  if (loading) {
    return (
      <div className={pageStyles.page}>
        <PageHeader eyebrow="Reports" title="Reports & Analytics" />
        <LoadingState label="Aggregating MongoDB project analytics..." />
      </div>
    );
  }

  if (error) {
    return (
      <div className={pageStyles.page}>
        <PageHeader eyebrow="Reports" title="Reports & Analytics" />
        <ErrorState message={error} onRetry={loadAnalytics} />
      </div>
    );
  }

  if (!data) {
    return (
      <div className={pageStyles.page}>
        <PageHeader eyebrow="Reports" title="Reports & Analytics" />
        <EmptyState icon={BarChart3} title="No data available" description="Create issues and sprints to generate analytics." />
      </div>
    );
  }

  const statusChartData = [
    { name: 'To Do', count: data.issuesByStatus?.todo || 0 },
    { name: 'In Progress', count: data.issuesByStatus?.in_progress || 0 },
    { name: 'In Review', count: data.issuesByStatus?.in_review || 0 },
    { name: 'Testing', count: data.issuesByStatus?.testing || 0 },
    { name: 'Done', count: data.issuesByStatus?.done || 0 },
    { name: 'Blocked', count: data.issuesByStatus?.blocked || 0 },
  ];

  const priorityChartData = [
    { name: 'Low', count: data.issuesByPriority?.low || 0 },
    { name: 'Medium', count: data.issuesByPriority?.medium || 0 },
    { name: 'High', count: data.issuesByPriority?.high || 0 },
    { name: 'Critical', count: data.issuesByPriority?.critical || 0 },
  ];

  const typeChartData = [
    { name: 'Task', count: data.issuesByType?.task || 0 },
    { name: 'Bug', count: data.issuesByType?.bug || 0 },
    { name: 'Story', count: data.issuesByType?.story || 0 },
    { name: 'Epic', count: data.issuesByType?.epic || 0 },
  ];

  return (
    <div className={pageStyles.page}>
      <PageHeader
        eyebrow={`${data.projectKey || ''} · Reports`}
        title="Reports & Analytics"
        subtitle={`Real-time project metrics aggregated from MongoDB for ${data.projectName || 'this project'}.`}
      />

      <GlassPanel padding="sm">
        <div className={pageStyles.toolbar}>
          <div className={pageStyles.toolbarLeft}>
            <select className={pageStyles.select} value={sprintId} onChange={(e) => setSprintId(e.target.value)}>
              <option value="">All Sprints & Backlog</option>
              <option value="backlog">Backlog Only</option>
              {sprints.map((s) => (
                <option key={s._id} value={s._id}>{s.name} ({s.status})</option>
              ))}
            </select>

            <select className={pageStyles.select} value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
              <option value="">All Members</option>
              {members.map((m) => (
                <option key={m.user._id} value={m.user._id}>{m.user.name}</option>
              ))}
            </select>

            <input type="date" className={pageStyles.input} value={startDate} onChange={(e) => setStartDate(e.target.value)} title="From date" />
            <input type="date" className={pageStyles.input} value={endDate} onChange={(e) => setEndDate(e.target.value)} title="To date" />
          </div>
          <Badge variant="outline" mono>{data.progressPct}% project completion</Badge>
        </div>
      </GlassPanel>

      <div className={pageStyles.kpiGrid4}>
        <GlassPanel padding="md" className={pageStyles.kpiCard}>
          <div className={pageStyles.kpiIconBox}><Layers size={18} /></div>
          <div className={pageStyles.kpiMeta}>
            <span className={pageStyles.kpiLabel}>Total Issues</span>
            <span className={pageStyles.kpiValue}>{data.totalIssues}</span>
          </div>
        </GlassPanel>
        <GlassPanel padding="md" className={pageStyles.kpiCard}>
          <div className={pageStyles.kpiIconBox}><CheckCircle2 size={18} /></div>
          <div className={pageStyles.kpiMeta}>
            <span className={pageStyles.kpiLabel}>Completed Issues</span>
            <span className={pageStyles.kpiValue}>{data.completedIssues}</span>
          </div>
        </GlassPanel>
        <GlassPanel padding="md" className={pageStyles.kpiCard}>
          <div className={pageStyles.kpiIconBox}><Clock size={18} /></div>
          <div className={pageStyles.kpiMeta}>
            <span className={pageStyles.kpiLabel}>Pending Issues</span>
            <span className={pageStyles.kpiValue}>{data.pendingIssues}</span>
          </div>
        </GlassPanel>
        <GlassPanel padding="md" className={pageStyles.kpiCard}>
          <div className={pageStyles.kpiIconBox}><AlertTriangle size={18} /></div>
          <div className={pageStyles.kpiMeta}>
            <span className={pageStyles.kpiLabel}>Overdue Issues</span>
            <span className={pageStyles.kpiValue}>{data.overdueIssues || 0}</span>
          </div>
        </GlassPanel>
      </div>

      <div className={pageStyles.grid2}>
        <GlassPanel padding="md">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <div>
              <h2 style={{ fontSize: 'var(--text-base)', fontWeight: 600 }}>Sprint Burndown</h2>
              <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                {data.burndown?.hasSufficientData
                  ? `${data.burndown.sprintName} (${data.burndown.progressPct}% done)`
                  : 'Insufficient sprint issue data for burndown'}
              </p>
            </div>
            {data.burndown?.hasSufficientData && (
              <Badge variant="outline" mono>
                {data.burndown.completedPoints}/{data.burndown.totalPoints} pts
              </Badge>
            )}
          </div>
          <div style={{ width: '100%', height: 240 }}>
            {data.burndown?.hasSufficientData && data.burndown.series?.length ? (
              <ResponsiveContainer>
                <AreaChart data={data.burndown.series}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                  <XAxis dataKey="date" stroke="var(--text-muted)" fontSize={11} />
                  <YAxis stroke="var(--text-muted)" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      background: 'var(--bg-surface-1)',
                      border: '1px solid var(--border-default)',
                      borderRadius: 10,
                      fontSize: 12,
                    }}
                  />
                  <Area type="monotone" dataKey="ideal" stroke="var(--text-muted)" fill="var(--bg-surface-2)" strokeDasharray="4 4" />
                  <Area type="monotone" dataKey="remaining" stroke="var(--text-primary)" fill="var(--border-default)" />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <p style={{ color: 'var(--text-muted)', fontSize: 12, paddingTop: 80, textAlign: 'center' }}>
                Assign issues to an active sprint to compute a burndown chart.
              </p>
            )}
          </div>
        </GlassPanel>

        <GlassPanel padding="md">
          <div style={{ marginBottom: 12 }}>
            <h2 style={{ fontSize: 'var(--text-base)', fontWeight: 600 }}>Sprint Velocity</h2>
            <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>Planned vs completed story points per sprint</p>
          </div>
          <div style={{ width: '100%', height: 240 }}>
            {(data.sprintVelocity || []).length > 0 ? (
              <ResponsiveContainer>
                <BarChart data={data.sprintVelocity}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                  <XAxis dataKey="name" stroke="var(--text-muted)" fontSize={10} />
                  <YAxis stroke="var(--text-muted)" fontSize={11} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      background: 'var(--bg-surface-1)',
                      border: '1px solid var(--border-default)',
                      borderRadius: 10,
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="plannedPoints" name="Planned Pts" fill="var(--text-muted)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="completedPoints" name="Completed Pts" fill="var(--text-primary)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <p style={{ color: 'var(--text-muted)', fontSize: 12, paddingTop: 80, textAlign: 'center' }}>
                No sprints recorded in this project yet.
              </p>
            )}
          </div>
        </GlassPanel>
      </div>

      <div className={pageStyles.grid3}>
        <GlassPanel padding="md">
          <h2 style={{ fontSize: 'var(--text-base)', fontWeight: 600, marginBottom: 12 }}>Issues by Status</h2>
          <div style={{ width: '100%', height: 210 }}>
            <ResponsiveContainer>
              <BarChart data={statusChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                <XAxis dataKey="name" stroke="var(--text-muted)" fontSize={10} />
                <YAxis stroke="var(--text-muted)" fontSize={11} allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="count" fill="var(--text-primary)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassPanel>

        <GlassPanel padding="md">
          <h2 style={{ fontSize: 'var(--text-base)', fontWeight: 600, marginBottom: 12 }}>Issues by Priority</h2>
          <div style={{ width: '100%', height: 210 }}>
            <ResponsiveContainer>
              <BarChart data={priorityChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                <XAxis dataKey="name" stroke="var(--text-muted)" fontSize={11} />
                <YAxis stroke="var(--text-muted)" fontSize={11} allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="count" fill="var(--text-secondary)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassPanel>

        <GlassPanel padding="md">
          <h2 style={{ fontSize: 'var(--text-base)', fontWeight: 600, marginBottom: 12 }}>Issues by Type</h2>
          <div style={{ width: '100%', height: 210 }}>
            <ResponsiveContainer>
              <BarChart data={typeChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                <XAxis dataKey="name" stroke="var(--text-muted)" fontSize={11} />
                <YAxis stroke="var(--text-muted)" fontSize={11} allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="count" fill="var(--text-primary)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassPanel>
      </div>

      <GlassPanel padding="md">
        <h2 style={{ fontSize: 'var(--text-base)', fontWeight: 600, marginBottom: 12 }}>Team Workload & Individual Completion</h2>
        <div className={pageStyles.tableWrap}>
          <table className={pageStyles.table}>
            <thead>
              <tr>
                <th>Member</th>
                <th>Role</th>
                <th>Assigned</th>
                <th>Completed</th>
                <th>Open</th>
              </tr>
            </thead>
            <tbody>
              {(data.teamWorkload || []).length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ color: 'var(--text-muted)' }}>No team workload recorded yet.</td>
                </tr>
              ) : (
                data.teamWorkload.map((w) => (
                  <tr key={w.userId}>
                    <td><strong>{w.name}</strong></td>
                    <td><Badge variant="outline">{w.role?.replace('_', ' ')}</Badge></td>
                    <td>{w.assigned}</td>
                    <td>{w.completed}</td>
                    <td>{w.inProgress}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </GlassPanel>
    </div>
  );
};
