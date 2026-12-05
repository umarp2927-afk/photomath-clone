import React, { useState, useEffect, useRef } from 'react';
import {
  Camera,
  Upload,
  Calculator,
  Sparkles,
  History,
  Trash2,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Copy,
  Check,
  Download,
} from 'lucide-react';
import MathRenderer from './components/MathRenderer.jsx';

const EXAMPLE_PROBLEMS = [
  '2x^2 - 5x + 3 = 0',
  'Integrate (3x^2 + 4x - 1) dx',
  'Solve for x: (x + 4)/3 = 2x - 1',
  'Find the derivative of sin(2x) + x^3',
];

const MATH_SYMBOLS = ['^2', '√()', '/', '(', ')', 'π', '∫', '=', '+', '-'];

export default function App() {
  const [mode, setMode] = useState('photo'); // 'photo' | 'type'
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [problemText, setProblemText] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [solution, setSolution] = useState(null);
  const [copied, setCopied] = useState(false);
  const [installPrompt, setInstallPrompt] = useState(null);

  const [serverStatus, setServerStatus] = useState({ checked: false, ok: false, apiKeyConfigured: false });
  const [history, setHistory] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('mathsnap_history') || '[]');
    } catch {
      return [];
    }
  });

  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);

  // Check if backend & Gemini API key are ready
  useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json())
      .then((data) => {
        setServerStatus({
          checked: true,
          ok: data.status === 'ok',
          apiKeyConfigured: Boolean(data.apiKeyConfigured),
        });
      })
      .catch(() => {
        setServerStatus({ checked: true, ok: false, apiKeyConfigured: false });
      });
  }, []);

  // Save history to browser storage whenever it changes
  useEffect(() => {
    localStorage.setItem('mathsnap_history', JSON.stringify(history));
  }, [history]);

  // Allow pasting a screenshot directly with Ctrl+V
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

  // Capture browser's PWA "Install App" prompt so we can show our own Install button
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
      setError('Please select a valid image file (JPG, PNG, or WEBP).');
      return;
    }
    setError('');
    setImageFile(file);
    const reader = new FileReader();
    reader.onload = (e) => setImagePreview(e.target.result);
    reader.readAsDataURL(file);
  };

  const clearImage = () => {
    setImageFile(null);
    setImagePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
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
      setError('Please upload, snap, or paste a photo of a math problem first.');
      return;
    }
    if (mode === 'type' && !problemText.trim()) {
      setError('Please type a math problem first.');
      return;
    }

    setLoading(true);
    setSolution(null);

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
        throw new Error(data.error || 'Failed to solve the math problem.');
      }

      setSolution(data);

      // Add to recent history (keep last 10)
      const entry = {
        id: Date.now(),
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        ...data,
      };
      setHistory((prev) => [entry, ...prev].slice(0, 10));
    } catch (err) {
      setError(err.message || 'Could not reach the server. Is the backend running?');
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

  return (
    <div className="app-shell">
      {/* Top Navbar */}
      <header className="navbar">
        <div className="brand">
          <div className="brand-icon">
            <Calculator size={22} />
          </div>
          <div>
            <h1>MathSnap</h1>
            <span className="tagline">AI PhotoMath Calculator</span>
          </div>
        </div>

        <div className="nav-right">
          {installPrompt && (
            <button type="button" className="btn-install" onClick={handleInstallApp}>
              <Download size={15} />
              Install App
            </button>
          )}
          {serverStatus.checked && (
            <div
              className={`status-pill ${
                serverStatus.ok && serverStatus.apiKeyConfigured
                  ? 'status-ok'
                  : 'status-warn'
              }`}
            >
              <span className="status-dot" />
              {!serverStatus.ok
                ? 'Backend offline'
                : serverStatus.apiKeyConfigured
                  ? 'AI Ready'
                  : 'API Key needed'}
            </div>
          )}
        </div>
      </header>

      <main className="main-grid">
        {/* Left Column: Input Card */}
        <section className="card input-card">
          <div className="mode-tabs">
            <button
              type="button"
              className={`tab-btn ${mode === 'photo' ? 'active' : ''}`}
              onClick={() => setMode('photo')}
            >
              <Camera size={18} />
              Scan / Upload Photo
            </button>
            <button
              type="button"
              className={`tab-btn ${mode === 'type' ? 'active' : ''}`}
              onClick={() => setMode('type')}
            >
              <Calculator size={18} />
              Type Problem
            </button>
          </div>

          <form onSubmit={handleSolve}>
            {mode === 'photo' ? (
              <div className="photo-section">
                {!imagePreview ? (
                  <div
                    className={`dropzone ${isDragging ? 'dragging' : ''}`}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <div className="dropzone-icon">
                      <Upload size={28} />
                    </div>
                    <h3>Drop a math photo here</h3>
                    <p>Click to browse, take a photo, or press Ctrl+V to paste a screenshot</p>

                    <div className="upload-actions" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <Upload size={16} />
                        Choose Image
                      </button>
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => cameraInputRef.current?.click()}
                      >
                        <Camera size={16} />
                        Use Camera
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
                ) : (
                  <div className="preview-box">
                    <img src={imagePreview} alt="Math problem preview" />
                    <button
                      type="button"
                      className="remove-img-btn"
                      onClick={clearImage}
                      title="Remove image"
                    >
                      <X size={18} />
                    </button>
                  </div>
                )}

                <input
                  type="text"
                  className="note-input"
                  placeholder="Optional note (e.g. 'Solve only question #2')"
                  value={problemText}
                  onChange={(e) => setProblemText(e.target.value)}
                />
              </div>
            ) : (
              <div className="type-section">
                <textarea
                  className="math-textarea"
                  rows={4}
                  placeholder="Type any math problem... e.g. 2x^2 - 5x + 3 = 0"
                  value={problemText}
                  onChange={(e) => setProblemText(e.target.value)}
                />

                <div className="symbol-bar">
                  {MATH_SYMBOLS.map((sym) => (
                    <button
                      key={sym}
                      type="button"
                      className="symbol-btn"
                      onClick={() => setProblemText((prev) => prev + sym)}
                    >
                      {sym}
                    </button>
                  ))}
                </div>

                <div className="examples">
                  <span className="examples-label">Try an example:</span>
                  <div className="example-chips">
                    {EXAMPLE_PROBLEMS.map((ex) => (
                      <button
                        key={ex}
                        type="button"
                        className="chip"
                        onClick={() => setProblemText(ex)}
                      >
                        {ex}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {error && (
              <div className="error-banner">
                <AlertCircle size={18} />
                <span>{error}</span>
              </div>
            )}

            <button type="submit" className="btn-primary solve-btn" disabled={loading}>
              {loading ? (
                <>
                  <Loader2 size={20} className="spin" />
                  Solving step-by-step...
                </>
              ) : (
                <>
                  <Sparkles size={20} />
                  Solve Problem
                </>
              )}
            </button>
          </form>
        </section>

        {/* Right Column: Solution Card */}
        <section className="card solution-card">
          {!solution && !loading && (
            <div className="empty-solution">
              <div className="empty-icon">
                <Sparkles size={32} />
              </div>
              <h2>Your step-by-step solution will appear here</h2>
              <p>
                Snap a handwritten equation, paste a screenshot, or type a problem on the left to
                see every step clearly explained.
              </p>
            </div>
          )}

          {loading && (
            <div className="empty-solution">
              <Loader2 size={40} className="spin accent-icon" />
              <h2>Reading & solving your math problem...</h2>
              <p>Breaking it down into clear, easy-to-follow steps.</p>
            </div>
          )}

          {solution && !loading && (
            <div className="solution-content">
              <div className="solution-header">
                <span className="topic-badge">{solution.topic || 'Mathematics'}</span>
                <span className="solved-label">
                  <CheckCircle2 size={16} /> Solved
                </span>
              </div>

              <div className="recognized-box">
                <div className="box-label">Recognized Problem</div>
                <div className="math-display">
                  <MathRenderer latex={solution.recognizedProblem} displayMode />
                </div>
              </div>

              <div className="answer-box">
                <div className="answer-header">
                  <span className="box-label">Final Answer</span>
                  <button
                    type="button"
                    className="copy-btn"
                    onClick={copyFinalAnswer}
                    title="Copy LaTeX answer"
                  >
                    {copied ? <Check size={15} /> : <Copy size={15} />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <div className="math-display answer-math">
                  <MathRenderer latex={solution.finalAnswer} displayMode />
                </div>
              </div>

              <div className="steps-section">
                <h3>Step-by-Step Explanation</h3>
                <ol className="steps-list">
                  {solution.steps?.map((step, index) => (
                    <li key={index} className="step-item">
                      <div className="step-number">{index + 1}</div>
                      <div className="step-body">
                        <h4>{step.title}</h4>
                        <p>{step.explanation}</p>
                        {step.math && (
                          <div className="step-math">
                            <MathRenderer latex={step.math} displayMode />
                          </div>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          )}
        </section>
      </main>

      {/* Recent History */}
      {history.length > 0 && (
        <section className="card history-card">
          <div className="history-header">
            <div className="history-title">
              <History size={18} />
              <h3>Recent Problems</h3>
            </div>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setHistory([])}
            >
              <Trash2 size={15} />
              Clear
            </button>
          </div>
          <div className="history-grid">
            {history.map((item) => (
              <button
                key={item.id}
                type="button"
                className="history-item"
                onClick={() => setSolution(item)}
              >
                <div className="history-meta">
                  <span className="history-topic">{item.topic}</span>
                  <span className="history-time">{item.timestamp}</span>
                </div>
                <div className="history-problem">
                  <MathRenderer latex={item.recognizedProblem} />
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
