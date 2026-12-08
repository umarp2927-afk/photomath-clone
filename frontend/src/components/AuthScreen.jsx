import React, { useState } from 'react';
import { Loader2, AlertCircle, ArrowRight } from 'lucide-react';
import { supabase } from '../lib/supabase.js';

export default function AuthScreen({ onContinueAsGuest }) {
  const [isSignUp, setIsSignUp] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const handleEmailAuth = async (e) => {
    e.preventDefault();
    if (!supabase) {
      onContinueAsGuest();
      return;
    }

    setError('');
    setNotice('');
    setLoading(true);

    try {
      if (isSignUp) {
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: window.location.origin,
          },
        });
        if (signUpErr) throw signUpErr;

        if (!data?.session) {
          setNotice(
            'Check your inbox and click the confirmation link we sent, then sign in below.'
          );
          setIsSignUp(false);
        }
      } else {
        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInErr) throw signInErr;
      }
    } catch (err) {
      setError(err.message || 'Could not complete request.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (!supabase) return;
    setError('');
    setGoogleLoading(true);
    try {
      const { error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
        },
      });
      if (oauthErr) throw oauthErr;
    } catch (err) {
      setError(err.message || 'Google sign-in could not start.');
      setGoogleLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-shell">
        <div className="auth-brand">
          <span className="wordmark-title">MathSnap</span>
          <span className="wordmark-by">by Umar</span>
        </div>

        <div className="auth-box">
          <h1>{isSignUp ? 'Create your account' : 'Welcome back'}</h1>
          <p className="auth-lead">
            {isSignUp
              ? 'Save your solved equations, graphs, and bookmarked problems across every device.'
              : 'Sign in to access your saved math library.'}
          </p>

          <button
            type="button"
            className="btn-google"
            onClick={handleGoogleSignIn}
            disabled={googleLoading || loading}
          >
            {googleLoading ? (
              <Loader2 size={16} className="spin" />
            ) : (
              <svg width="17" height="17" viewBox="0 0 48 48" aria-hidden="true">
                <path
                  fill="#EA4335"
                  d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                />
                <path
                  fill="#4285F4"
                  d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                />
                <path
                  fill="#FBBC05"
                  d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                />
                <path
                  fill="#34A853"
                  d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                />
              </svg>
            )}
            <span>Continue with Google</span>
          </button>

          <div className="auth-divider">
            <span>or with email</span>
          </div>

          <form onSubmit={handleEmailAuth} className="auth-form">
            <label className="auth-label">
              Email address
              <input
                type="email"
                required
                className="text-input auth-input"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>

            <label className="auth-label">
              Password
              <input
                type="password"
                required
                minLength={6}
                className="text-input auth-input"
                placeholder="Minimum 6 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>

            {error && (
              <div className="error-box">
                <AlertCircle size={15} />
                <span>{error}</span>
              </div>
            )}

            {notice && <div className="notice-box">{notice}</div>}

            <button type="submit" className="btn-solve auth-submit" disabled={loading || googleLoading}>
              {loading ? (
                <>
                  <Loader2 size={15} className="spin" />
                  Please wait...
                </>
              ) : isSignUp ? (
                'Sign Up'
              ) : (
                'Sign In'
              )}
            </button>
          </form>

          <div className="auth-switch">
            {isSignUp ? 'Already have an account?' : 'Need an account?'}{' '}
            <button
              type="button"
              className="example-link"
              onClick={() => {
                setIsSignUp(!isSignUp);
                setError('');
                setNotice('');
              }}
            >
              {isSignUp ? 'Sign in' : 'Sign up'}
            </button>
          </div>
        </div>

        <button type="button" className="guest-btn" onClick={onContinueAsGuest}>
          <span>Continue as a guest</span>
          <ArrowRight size={15} />
        </button>
      </div>
    </div>
  );
}
