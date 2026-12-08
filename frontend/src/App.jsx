import React, { useState, useEffect, useRef } from 'react';
import {
  Camera,
  Upload,
  ArrowRight,
  Trash2,
  X,
  AlertCircle,
  Loader2,
  Copy,
  Check,
  Download,
  Crop,
  RotateCcw,
  FileDown,
  Send,
  Star,
  LogOut,
  User,
} from 'lucide-react';
import MathRenderer from './components/MathRenderer.jsx';
import ImageCropper from './components/ImageCropper.jsx';
import GraphPlotter from './components/GraphPlotter.jsx';
import AuthScreen from './components/AuthScreen.jsx';
import { supabase } from './lib/supabase.js';

const FOLLOWUP_SUGGESTIONS = [
  'Explain this more simply',
  'Show an alternative method',
  'How do I verify this answer?',
];

const EXAMPLE_PROBLEMS = [
  '2x^2 - 5x + 3 = 0',
  'Integrate (3x^2 + 4x - 1) dx',
  '(x + 4)/3 = 2x - 1',
  'd/dx [sin(2x) + x^3]',
];

const MATH_SYMBOLS = ['^2', '√()', '/', '(', ')', 'π', '∫', '=', '+', '-'];

export default function App() {
  const [mode, setMode] = useState('photo'); // 'photo' | 'type'
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [originalImage, setOriginalImage] = useState(null); // { file, preview } so user can reset crop
  const [isCropping, setIsCropping] = useState(false);
  const [problemText, setProblemText] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [solution, setSolution] = useState(null);
  const [copied, setCopied] = useState(false);
  const [installPrompt, setInstallPrompt] = useState(null);

  const [followUps, setFollowUps] = useState([]);
  const [followUpInput, setFollowUpInput] = useState('');
  const [followUpLoading, setFollowUpLoading] = useState(false);
  const [followUpError, setFollowUpError] = useState('');

  // Auth & Cloud Database state (Supabase)
  const [user, setUser] = useState(null);
  const [authChecking, setAuthChecking] = useState(Boolean(supabase));
  const [guestMode, setGuestMode] = useState(() => {
    try {
      return sessionStorage.getItem('mathsnap_guest') === '1';
    } catch {
      return false;
    }
  });
  const [cloudHistory, setCloudHistory] = useState([]);
  const [historyFilter, setHistoryFilter] = useState('all'); // 'all' | 'saved'

  // Fallback browser storage for guests who haven't signed in
  const [localHistory, setLocalHistory] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('mathsnap_history') || '[]');
    } catch {
      return [];
    }
  });

  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const solutionRef = useRef(null);

  useEffect(() => {
    localStorage.setItem('mathsnap_history', JSON.stringify(localHistory));
  }, [localHistory]);

  // Listen to Supabase login / logout session changes
  useEffect(() => {
    if (!supabase) {
      setAuthChecking(false);
      return;
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      setAuthChecking(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setAuthChecking(false);
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  // Load user's saved solutions from PostgreSQL whenever they sign in
  const fetchCloudHistory = async (currentUser) => {
    if (!supabase || !currentUser) {
      setCloudHistory([]);
      return;
    }
    const { data, error: fetchErr } = await supabase
      .from('solutions')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(30);

    if (!fetchErr && Array.isArray(data)) {
      setCloudHistory(
        data.map((row) => ({
          id: row.id,
          recognizedProblem: row.recognized_problem,
          topic: row.topic,
          finalAnswer: row.final_answer,
          steps: row.steps || [],
          graph: row.graph || null,
          isBookmarked: Boolean(row.is_bookmarked),
          timestamp: new Date(row.created_at).toLocaleDateString([], {
            month: 'short',
            day: 'numeric',
          }),
        }))
      );
    }
  };

  useEffect(() => {
    fetchCloudHistory(user);
  }, [user]);

  useEffect(() => {
    const handlePaste = (e) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            handleImageSelect(file);
            setMode('photo');
          }
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, []);

  useEffect(() => {
    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
  }, []);

  const handleInstallApp = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === 'accepted') {
      setInstallPrompt(null);
    }
  };

  const handleImageSelect = (file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please choose an image file (JPG, PNG, or WEBP).');
      return;
    }
    setError('');
    setImageFile(file);
    setIsCropping(false);
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target.result;
      setImagePreview(dataUrl);
      setOriginalImage({ file, preview: dataUrl });
    };
    reader.readAsDataURL(file);
  };

  const clearImage = () => {
    setImageFile(null);
    setImagePreview(null);
    setOriginalImage(null);
    setIsCropping(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  };

  const handleApplyCrop = (croppedFile, croppedPreview) => {
    setImageFile(croppedFile);
    setImagePreview(croppedPreview);
    setIsCropping(false);
  };

  const handleResetCrop = () => {
    if (!originalImage) return;
    setImageFile(originalImage.file);
    setImagePreview(originalImage.preview);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleImageSelect(file);
  };

  const handleSolve = async (e) => {
    e?.preventDefault();
    setError('');

    if (mode === 'photo' && !imageFile) {
      setError('Add or paste a photo of a math problem first.');
      return;
    }
    if (mode === 'type' && !problemText.trim()) {
      setError('Enter a math problem first.');
      return;
    }

    setLoading(true);
    setSolution(null);
    setFollowUps([]);
    setFollowUpInput('');
    setFollowUpError('');

    try {
      const formData = new FormData();
      if (mode === 'photo' && imageFile) {
        formData.append('image', imageFile);
      }
      if (problemText.trim()) {
        formData.append('problemText', problemText.trim());
      }

      const response = await fetch('/api/solve', {
        method: 'POST',
        body: formData,
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Could not solve this problem.');
      }

      setSolution(data);

      if (supabase && user) {
        const { data: inserted } = await supabase
          .from('solutions')
          .insert({
            user_id: user.id,
            topic: data.topic || 'Mathematics',
            recognized_problem: data.recognizedProblem,
            final_answer: data.finalAnswer,
            steps: data.steps || [],
            graph: data.graph || null,
          })
          .select()
          .single();

        if (inserted) {
          const cloudEntry = {
            id: inserted.id,
            recognizedProblem: inserted.recognized_problem,
            topic: inserted.topic,
            finalAnswer: inserted.final_answer,
            steps: inserted.steps || [],
            graph: inserted.graph || null,
            isBookmarked: Boolean(inserted.is_bookmarked),
            timestamp: new Date(inserted.created_at).toLocaleDateString([], {
              month: 'short',
              day: 'numeric',
            }),
          };
          setCloudHistory((prev) => [cloudEntry, ...prev]);
          setSolution(cloudEntry);
        }
      } else {
        const entry = {
          id: Date.now(),
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          isBookmarked: false,
          ...data,
        };
        setLocalHistory((prev) => [entry, ...prev].slice(0, 15));
      }

      setTimeout(() => {
        solutionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } catch (err) {
      setError(err.message || 'Could not reach the server. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const copyFinalAnswer = () => {
    if (!solution?.finalAnswer) return;
    navigator.clipboard.writeText(solution.finalAnswer);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadPdf = () => {
    const prevTitle = document.title;
    const topicSlug = (solution?.topic || 'Solution').replace(/[^\w\s-]/g, '').trim();
    document.title = `MathSnap - ${topicSlug}`;
    window.print();
    setTimeout(() => {
      document.title = prevTitle;
    }, 300);
  };

  const handleFollowUpSubmit = async (questionOverride) => {
    const question = (typeof questionOverride === 'string' ? questionOverride : followUpInput).trim();
    if (!question || !solution || followUpLoading) return;

    setFollowUpError('');
    setFollowUpLoading(true);

    try {
      const response = await fetch('/api/followup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          problem: solution.recognizedProblem,
          finalAnswer: solution.finalAnswer,
          steps: solution.steps,
          question,
          conversation: followUps,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Could not answer your question.');
      }

      setFollowUps((prev) => [...prev, { question, answer: data.answer, math: data.math }]);
      setFollowUpInput('');
    } catch (err) {
      setFollowUpError(err.message || 'Could not reach the server.');
    } finally {
      setFollowUpLoading(false);
    }
  };

  const toggleBookmark = async (item, e) => {
    e?.stopPropagation();
    const nextVal = !item.isBookmarked;

    if (supabase && user) {
      setCloudHistory((prev) =>
        prev.map((h) => (h.id === item.id ? { ...h, isBookmarked: nextVal } : h))
      );
      await supabase.from('solutions').update({ is_bookmarked: nextVal }).eq('id', item.id);
    } else {
      setLocalHistory((prev) =>
        prev.map((h) => (h.id === item.id ? { ...h, isBookmarked: nextVal } : h))
      );
    }

    if (solution?.id === item.id) {
      setSolution((prev) => (prev ? { ...prev, isBookmarked: nextVal } : prev));
    }
  };

  const handleClearHistory = async () => {
    if (supabase && user) {
      await supabase.from('solutions').delete().eq('user_id', user.id);
      setCloudHistory([]);
    } else {
      setLocalHistory([]);
    }
  };

  const activeHistory = user ? cloudHistory : localHistory;
  const displayedHistory =
    historyFilter === 'saved'
      ? activeHistory.filter((item) => item.isBookmarked)
      : activeHistory;

  const enterGuestMode = () => {
    try {
      sessionStorage.setItem('mathsnap_guest', '1');
    } catch {
      // ignore storage errors
    }
    setGuestMode(true);
  };

  const openSignInScreen = () => {
    try {
      sessionStorage.removeItem('mathsnap_guest');
    } catch {
      // ignore storage errors
    }
    setGuestMode(false);
  };

  const handleSignOut = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    openSignInScreen();
  };

  if (authChecking) {
    return <div className="page" />;
  }

  if (supabase && !user && !guestMode) {
    return <AuthScreen onContinueAsGuest={enterGuestMode} />;
  }

  return (
    <div className="page">
      <header className="topbar">
        <div className="wordmark">
          <span className="wordmark-title">MathSnap</span>
          <span className="wordmark-by">by Umar</span>
        </div>

        <div className="topbar-actions">
          {installPrompt && (
            <button type="button" className="btn-outline" onClick={handleInstallApp}>
              <Download size={14} />
              Install
            </button>
          )}

          {supabase && (
            user ? (
              <div className="user-bar">
                <span className="user-email" title={user.email}>
                  {user.email?.split('@')[0]}
                </span>
                <button
                  type="button"
                  className="btn-text"
                  onClick={handleSignOut}
                  title="Sign out"
                >
                  <LogOut size={14} />
                  Sign out
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="btn-outline"
                onClick={openSignInScreen}
              >
                <User size={14} />
                Sign in
              </button>
            )
          )}
        </div>
      </header>

      <main className="container">
        <div className="intro">
          <h1>Step-by-step math solver</h1>
          <p>Upload a photo of a handwritten equation, paste a screenshot, or type it below.</p>
        </div>

        {/* Input Workbench */}
        <section className="workbench">
          <div className="tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'photo'}
              className={`tab ${mode === 'photo' ? 'tab-active' : ''}`}
              onClick={() => setMode('photo')}
            >
              Photo
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'type'}
              className={`tab ${mode === 'type' ? 'tab-active' : ''}`}
              onClick={() => setMode('type')}
            >
              Type Equation
            </button>
          </div>

          <form onSubmit={handleSolve} className="workbench-body">
            {mode === 'photo' ? (
              <div>
                {!imagePreview ? (
                  <div
                    className={`dropzone ${isDragging ? 'dropzone-active' : ''}`}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <p className="dropzone-lead">
                      Drop an image here, click to browse, or press <kbd>Ctrl</kbd> + <kbd>V</kbd>
                    </p>
                    <div className="dropzone-buttons" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        className="btn-outline"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <Upload size={15} />
                        Choose File
                      </button>
                      <button
                        type="button"
                        className="btn-outline"
                        onClick={() => cameraInputRef.current?.click()}
                      >
                        <Camera size={15} />
                        Take Photo
                      </button>
                    </div>

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={(e) => handleImageSelect(e.target.files?.[0])}
                    />
                    <input
                      ref={cameraInputRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      hidden
                      onChange={(e) => handleImageSelect(e.target.files?.[0])}
                    />
                  </div>
                ) : isCropping ? (
                  <ImageCropper
                    imageSrc={originalImage?.preview || imagePreview}
                    onApply={handleApplyCrop}
                    onCancel={() => setIsCropping(false)}
                  />
                ) : (
                  <div className="preview-block">
                    <div className="preview-wrap">
                      <img src={imagePreview} alt="Uploaded math problem" />
                      <button
                        type="button"
                        className="remove-btn"
                        onClick={clearImage}
                        title="Remove photo"
                      >
                        <X size={16} />
                      </button>
                    </div>
                    <div className="preview-toolbar">
                      <button
                        type="button"
                        className="btn-outline"
                        onClick={() => setIsCropping(true)}
                      >
                        <Crop size={14} />
                        Crop Equation
                      </button>
                      {originalImage && imagePreview !== originalImage.preview && (
                        <button
                          type="button"
                          className="btn-text"
                          onClick={handleResetCrop}
                        >
                          <RotateCcw size={14} />
                          Reset original
                        </button>
                      )}
                    </div>
                  </div>
                )}

                <input
                  type="text"
                  className="text-input"
                  placeholder="Optional note (e.g. only solve part b)"
                  value={problemText}
                  onChange={(e) => setProblemText(e.target.value)}
                />
              </div>
            ) : (
              <div>
                <textarea
                  className="equation-input"
                  rows={3}
                  placeholder="e.g. 2x^2 - 5x + 3 = 0"
                  value={problemText}
                  onChange={(e) => setProblemText(e.target.value)}
                />

                <div className="keypad">
                  {MATH_SYMBOLS.map((sym) => (
                    <button
                      key={sym}
                      type="button"
                      className="key-btn"
                      onClick={() => setProblemText((prev) => prev + sym)}
                    >
                      {sym}
                    </button>
                  ))}
                </div>

                <div className="examples-row">
                  <span className="examples-label">Examples:</span>
                  {EXAMPLE_PROBLEMS.map((ex) => (
                    <button
                      key={ex}
                      type="button"
                      className="example-link"
                      onClick={() => setProblemText(ex)}
                    >
                      {ex}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {error && (
              <div className="error-box">
                <AlertCircle size={16} />
                <span>{error}</span>
              </div>
            )}

            <div className="submit-row">
              <button type="submit" className="btn-solve" disabled={loading}>
                {loading ? (
                  <>
                    <Loader2 size={16} className="spin" />
                    Working through steps...
                  </>
                ) : (
                  <>
                    Solve
                    <ArrowRight size={16} />
                  </>
                )}
              </button>
            </div>
          </form>
        </section>

        {/* Solution Sheet (only shown once there is a solution) */}
        {solution && !loading && (
          <section className="sheet" ref={solutionRef}>
            <div className="print-brand">
              <strong>MathSnap</strong> <span>by Umar</span>
            </div>

            <div className="sheet-top">
              <span className="sheet-topic">{solution.topic || 'Solution'}</span>
              <div className="sheet-actions">
                <button
                  type="button"
                  className="btn-text"
                  onClick={copyFinalAnswer}
                >
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  {copied ? 'Copied' : 'Copy answer'}
                </button>
                <button
                  type="button"
                  className="btn-outline btn-pdf"
                  onClick={handleDownloadPdf}
                >
                  <FileDown size={14} />
                  Save PDF
                </button>
              </div>
            </div>

            <div className="sheet-problem">
              <div className="field-label">Problem</div>
              <div className="math-block">
                <MathRenderer latex={solution.recognizedProblem} displayMode />
              </div>
            </div>

            <div className="sheet-answer">
              <div className="field-label">Answer</div>
              <div className="math-block answer-value">
                <MathRenderer latex={solution.finalAnswer} displayMode />
              </div>
            </div>

            {solution.graph?.expression && <GraphPlotter graph={solution.graph} />}

            <div className="steps-wrap">
              <h2>Steps</h2>
              <ol className="steps">
                {solution.steps?.map((step, index) => (
                  <li key={index} className="step">
                    <span className="step-idx">{String(index + 1).padStart(2, '0')}</span>
                    <div className="step-content">
                      <h3>{step.title}</h3>
                      <p>{step.explanation}</p>
                      {step.math && (
                        <div className="step-eq">
                          <MathRenderer latex={step.math} displayMode />
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            {/* Follow-up Question Section */}
            <div className="followup-section">
              <h2>Ask a follow-up</h2>

              {followUps.length > 0 && (
                <div className="followup-thread">
                  {followUps.map((item, idx) => (
                    <div key={idx} className="followup-turn">
                      <div className="followup-q">{item.question}</div>
                      <div className="followup-a">
                        <p>{item.answer}</p>
                        {item.math && (
                          <div className="step-eq">
                            <MathRenderer latex={item.math} displayMode />
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="followup-suggestions">
                {FOLLOWUP_SUGGESTIONS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    className="followup-chip"
                    disabled={followUpLoading}
                    onClick={() => handleFollowUpSubmit(prompt)}
                  >
                    {prompt}
                  </button>
                ))}
              </div>

              <div className="followup-form">
                <input
                  type="text"
                  className="followup-input"
                  placeholder="Ask about any step, e.g. Why did we factor in step 2?"
                  value={followUpInput}
                  onChange={(e) => setFollowUpInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleFollowUpSubmit();
                    }
                  }}
                />
                <button
                  type="button"
                  className="btn-solve btn-compact"
                  disabled={followUpLoading || !followUpInput.trim()}
                  onClick={() => handleFollowUpSubmit()}
                >
                  {followUpLoading ? <Loader2 size={14} className="spin" /> : <Send size={14} />}
                  Ask
                </button>
              </div>

              {followUpError && (
                <div className="error-box">
                  <AlertCircle size={15} />
                  <span>{followUpError}</span>
                </div>
              )}
            </div>
          </section>
        )}

        {/* Recent / Cloud Synced History */}
        {activeHistory.length > 0 && (
          <section className="history">
            <div className="history-top">
              <div className="history-heading-group">
                <h2>{user ? 'Your Library' : 'Recent'}</h2>
                <div className="history-filters">
                  <button
                    type="button"
                    className={`filter-pill ${historyFilter === 'all' ? 'active' : ''}`}
                    onClick={() => setHistoryFilter('all')}
                  >
                    All ({activeHistory.length})
                  </button>
                  <button
                    type="button"
                    className={`filter-pill ${historyFilter === 'saved' ? 'active' : ''}`}
                    onClick={() => setHistoryFilter('saved')}
                  >
                    Saved ({activeHistory.filter((i) => i.isBookmarked).length})
                  </button>
                </div>
              </div>
              <button
                type="button"
                className="btn-text"
                onClick={handleClearHistory}
              >
                <Trash2 size={14} />
                Clear all
              </button>
            </div>

            {displayedHistory.length === 0 ? (
              <p className="empty-filter">No saved problems yet. Click the star on any item to save it.</p>
            ) : (
              <ul className="history-list">
                {displayedHistory.map((item) => (
                  <li key={item.id} className="history-li">
                    <button
                      type="button"
                      className={`star-btn ${item.isBookmarked ? 'starred' : ''}`}
                      onClick={(e) => toggleBookmark(item, e)}
                      title={item.isBookmarked ? 'Remove from saved' : 'Save problem'}
                    >
                      <Star size={15} fill={item.isBookmarked ? 'currentColor' : 'none'} />
                    </button>
                    <button
                      type="button"
                      className="history-row"
                      onClick={() => {
                        setSolution(item);
                        setFollowUps([]);
                        setFollowUpError('');
                        setTimeout(() => {
                          solutionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }, 40);
                      }}
                    >
                      <span className="history-eq">
                        <MathRenderer latex={item.recognizedProblem} />
                      </span>
                      <span className="history-meta">
                        {item.topic} · {item.timestamp}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </main>

      <footer className="footer">
        <span>MathSnap by Umar Rafiq</span>
        <a
          href="https://github.com/umarp2927-afk/photomath-clone"
          target="_blank"
          rel="noreferrer"
        >
          GitHub
        </a>
      </footer>
    </div>
  );
}
