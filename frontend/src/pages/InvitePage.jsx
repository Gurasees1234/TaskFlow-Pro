import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useWorkspace } from '../hooks/useWorkspace';
import { invitationService } from '../services/invitationService';
import { BrandMark } from '../components/common/BrandMark';
import { GlassPanel } from '../components/ui/GlassPanel';
import { Button } from '../components/ui/Button';
import styles from './AuthPages.module.css';

export const InvitePage = () => {
  const { token } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuth();
  const { refreshWorkspaceMeta, selectProject } = useWorkspace();
  const [invitation, setInvitation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [accepting, setAccepting] = useState(false);

  useEffect(() => {
    invitationService.verifyToken(token)
      .then((data) => setInvitation(data.invitation))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [token]);

  const accept = async () => {
    setAccepting(true);
    setError('');
    try {
      const data = await invitationService.acceptByToken(token);
      selectProject(data.projectId);
      await refreshWorkspaceMeta(data.projectId);
      navigate(`/projects/${data.projectId}/dashboard`, { replace: true });
    } catch (err) {
      if (err.code === 'EMAIL_NOT_VERIFIED') {
        const params = new URLSearchParams({
          email: user?.email || invitation?.email || '',
          returnTo: `/invite/${token}`,
        });
        navigate(`/verify-email/pending?${params.toString()}`, { replace: true });
      } else {
        setError(err.message);
      }
    } finally {
      setAccepting(false);
    }
  };

  return (
    <div className={styles.authShell}>
      <div className={styles.backdropGlow} aria-hidden="true" />
      <div className={styles.authCardWrap}>
        <GlassPanel elevated padding="lg" className={styles.authCard}>
          <div className={styles.brandRow}><BrandMark /></div>
          {loading ? (
            <p className={styles.subheading}>Verifying invitation...</p>
          ) : error && !invitation ? (
            <><h1 className={styles.heading}>Invitation unavailable</h1><div className={styles.errorBox}>{error}</div></>
          ) : invitation?.status !== 'pending' ? (
            <>
              <h1 className={styles.heading}>
                {invitation?.status === 'expired'
                  ? 'Invitation expired'
                  : invitation?.status === 'accepted'
                    ? 'Invitation already accepted'
                    : invitation?.status === 'revoked'
                      ? 'Invitation revoked'
                      : 'Invitation unavailable'}
              </h1>
              <p className={styles.subheading}>
                {invitation?.status === 'expired'
                  ? 'Ask a project lead to resend this invitation.'
                  : invitation?.status === 'accepted'
                    ? 'This single-use invitation has already been used.'
                    : 'This invitation is no longer available.'}
              </p>
              <Link to={isAuthenticated ? '/projects' : '/login'} className={styles.link}>
                {isAuthenticated ? 'Go to Projects' : 'Sign in'}
              </Link>
            </>
          ) : (
            <>
              <span className={styles.eyebrow}>Project Invitation</span>
              <h1 className={styles.heading}>Join {invitation.project?.name || 'Project'}</h1>
              <p className={styles.subheading}>
                <strong>{invitation.inviter?.name || 'A teammate'}</strong> invited you to collaborate on{' '}
                <strong>{invitation.project?.name} ({invitation.project?.key})</strong> as{' '}
                <strong>{invitation.roleLabel}</strong>.
              </p>
              <p className={styles.subheading}>Issued for: <strong>{invitation.email}</strong></p>
              {invitation.message && <div className={styles.demoBox}>&ldquo;{invitation.message}&rdquo;</div>}
              {error && <div className={styles.errorBox}>{error}</div>}
              {isAuthenticated ? (
                <>
                  {user?.email?.toLowerCase() !== invitation.email?.toLowerCase() && (
                    <div className={styles.errorBox}>
                      You are signed in as {user?.email}. Sign in with {invitation.email} to accept this invitation.
                    </div>
                  )}
                  <Button
                    variant="primary"
                    size="lg"
                    onClick={accept}
                    disabled={accepting || user?.email?.toLowerCase() !== invitation.email?.toLowerCase()}
                  >
                    {accepting ? 'Joining project...' : 'Accept & Open Project'}
                  </Button>
                </>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <Button
                    variant="primary"
                    size="lg"
                    onClick={() => navigate('/login', { state: { from: { pathname: `/invite/${token}` } } })}
                  >
                    Sign in to Accept
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() =>
                      navigate('/register', {
                        state: { email: invitation.email, from: { pathname: `/invite/${token}` } },
                      })
                    }
                  >
                    Create Account with {invitation.email}
                  </Button>
                </div>
              )}
            </>
          )}
        </GlassPanel>
      </div>
    </div>
  );
};
