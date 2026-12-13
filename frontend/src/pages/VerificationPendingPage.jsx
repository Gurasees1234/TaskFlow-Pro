import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { authService } from '../services/authService';
import { BrandMark } from '../components/common/BrandMark';
import { GlassPanel } from '../components/ui/GlassPanel';
import { Button } from '../components/ui/Button';
import styles from './AuthPages.module.css';

export const VerificationPendingPage = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { verifyEmail } = useAuth();
  const [email, setEmail] = useState(
    searchParams.get('email') || location.state?.email || ''
  );
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const returnTo = searchParams.get('returnTo');
  const safeReturnTo =
    returnTo?.startsWith('/') && !returnTo.startsWith('//') ? returnTo : '/projects';

  const handleVerifyCode = async (event) => {
    event.preventDefault();
    setError('');
    setMessage('');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter your registered email address');
      return;
    }
    if (!/^\d{6}$/.test(code.trim())) {
      setError('Enter the 6-digit verification code from your email');
      return;
    }

    setVerifying(true);
    try {
      await verifyEmail({ email: email.trim().toLowerCase(), code: code.trim() });
      navigate(safeReturnTo, { replace: true });
    } catch (err) {
      setError(err.message || 'Verification failed. Check your code or request a new one.');
    } finally {
      setVerifying(false);
    }
  };

  const resend = async () => {
    setError('');
    setMessage('');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter a valid email address first');
      return;
    }

    setResending(true);
    try {
      const response = await authService.resendVerification({
        email: email.trim().toLowerCase(),
        returnTo: safeReturnTo !== '/projects' ? safeReturnTo : undefined,
      });
      setMessage(response.message);
    } catch (err) {
      setError(err.message || 'Unable to send a verification email. Please try again.');
    } finally {
      setResending(false);
    }
  };

  return (
    <div className={styles.authShell}>
      <div className={styles.backdropGlow} aria-hidden="true" />
      <div className={styles.authCardWrap}>
        <GlassPanel elevated padding="lg" className={styles.authCard}>
          <div className={styles.brandRow}><BrandMark /></div>
          <div>
            <span className={styles.eyebrow}>Account Verification</span>
            <h1 className={styles.heading}>Verify your email</h1>
            <p className={styles.subheading}>
              Enter the 6-digit code sent to your inbox, or click the verification link in that email. Codes expire in 15 minutes.
            </p>
          </div>
          {message && <div className={styles.successBox}>{message}</div>}
          {error && <div className={styles.errorBox}>{error}</div>}
          <form onSubmit={handleVerifyCode} className={styles.form}>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="verification-email">Email address</label>
              <input
                id="verification-email"
                type="email"
                autoComplete="email"
                className={styles.input}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="verification-code">6-digit verification code</label>
              <input
                id="verification-code"
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="123456"
                className={styles.input}
                style={{ fontFamily: 'var(--font-mono)', letterSpacing: '0.25em', fontSize: 18, textAlign: 'center' }}
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                autoFocus
              />
            </div>
            <Button type="submit" variant="primary" size="lg" disabled={verifying}>
              {verifying ? 'Verifying...' : 'Verify & Continue'}
            </Button>
            <Button type="button" variant="secondary" onClick={resend} disabled={resending}>
              {resending ? 'Sending...' : 'Resend verification email'}
            </Button>
          </form>
          <div className={styles.footerRow}>
            <span>Already verified?</span>
            <Link
              to="/login"
              state={safeReturnTo !== '/projects' ? { from: { pathname: safeReturnTo } } : undefined}
              className={styles.link}
            >
              Sign in
            </Link>
          </div>
        </GlassPanel>
      </div>
    </div>
  );
};
