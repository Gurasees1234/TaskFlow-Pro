import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { BrandMark } from '../components/common/BrandMark';
import { GlassPanel } from '../components/ui/GlassPanel';
import { Button } from '../components/ui/Button';
import styles from './AuthPages.module.css';

export const VerifyEmailPage = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { verifyEmail } = useAuth();
  const token = searchParams.get('token');
  const requestedReturnTo = searchParams.get('returnTo');
  const returnTo =
    requestedReturnTo?.startsWith('/') && !requestedReturnTo.startsWith('//')
      ? requestedReturnTo
      : '/projects';
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const verificationStartedFor = useRef(null);

  useEffect(() => {
    if (!token) {
      setStatus('invalid');
      return;
    }
    if (verificationStartedFor.current === token) return;
    verificationStartedFor.current = token;

    verifyEmail({ token })
      .then(() => {
        setStatus('success');
        setTimeout(() => navigate(returnTo, { replace: true }), 900);
      })
      .catch((err) => {
        setError(err.message);
        setStatus(err.status === 410 ? 'expired' : 'invalid');
      });
  }, [token, verifyEmail, navigate, returnTo]);

  return (
    <div className={styles.authShell}>
      <div className={styles.backdropGlow} aria-hidden="true" />
      <div className={styles.authCardWrap}>
        <GlassPanel elevated padding="lg" className={styles.authCard}>
          <div className={styles.brandRow}><BrandMark /></div>
          {status === 'loading' ? (
            <p className={styles.subheading}>Verifying your email address...</p>
          ) : status === 'success' ? (
            <>
              <h1 className={styles.heading}>Email verified</h1>
              <div className={styles.successBox}>
                Your account is verified and signed in. Redirecting you now...
              </div>
              <Button variant="primary" onClick={() => navigate(returnTo, { replace: true })}>
                Continue
              </Button>
            </>
          ) : status === 'expired' ? (
            <>
              <h1 className={styles.heading}>Verification link expired</h1>
              <div className={styles.errorBox}>{error}</div>
              <p className={styles.subheading}>Request a fresh verification code and link to continue.</p>
              <Link to={`/verify-email/pending?returnTo=${encodeURIComponent(returnTo)}`} className={styles.link}>
                Request a new verification email
              </Link>
            </>
          ) : (
            <>
              <h1 className={styles.heading}>Invalid verification link</h1>
              <div className={styles.errorBox}>{error || 'This link is invalid or has already been used.'}</div>
              <Link to={`/verify-email/pending?returnTo=${encodeURIComponent(returnTo)}`} className={styles.link}>
                Verify with 6-digit code or request a new link
              </Link>
            </>
          )}
        </GlassPanel>
      </div>
    </div>
  );
};
