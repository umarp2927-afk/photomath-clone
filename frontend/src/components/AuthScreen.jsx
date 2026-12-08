import React, { useState } from 'react';
import { Loader2, AlertCircle, ArrowRight } from 'lucide-react';
import { supabase } from '../lib/supabase.js';

export default function AuthScreen({ onContinueAsGuest }) {
  const [isSignUp, setIsSignUp] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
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

            <button type="submit" className="btn-solve auth-submit" disabled={loading}>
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
