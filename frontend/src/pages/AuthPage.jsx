import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Disc3, Eye, EyeOff } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { getApiError } from "../services/api";

export default function AuthPage({ mode = "login" }) {
  const { user, configured, login, register, loginWithGoogle, resetPassword } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const location = useLocation();

  if (user) return <Navigate to={location.state?.from || "/account"} replace />;

  const isRegister = mode === "register";
  const isReset = mode === "reset";

  async function submit(event) {
    event.preventDefault();
    setBusy(true); setError(""); setMessage("");
    try {
      if (isReset) {
        await resetPassword(email);
        setMessage("Password reset instructions have been sent to your email.");
      } else if (isRegister) {
        await register(name.trim(), email.trim(), password);
        navigate("/account");
      } else {
        await login(email.trim(), password);
        navigate(location.state?.from || "/account");
      }
    } catch (err) {
      setError(getApiError(err, "Authentication failed. Please check your details."));
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    setBusy(true); setError("");
    try {
      await loginWithGoogle();
      navigate("/account");
    } catch (err) {
      setError(getApiError(err, "Google sign-in failed."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-decoration">
        <div className="auth-decoration-record"><div /></div>
        <p>GOOD MUSIC<br /><em>STAYS WITH YOU.</em></p>
        <span>SS — EST. 2026</span>
      </div>
      <section className="auth-card">
        <Link to="/" className="auth-back"><ArrowLeft size={15} /> Back to SoundStop</Link>
        <div className="auth-heading">
          <span className="auth-icon"><Disc3 size={24} /></span>
          <p className="eyebrow">{isReset ? "ACCOUNT RECOVERY" : isRegister ? "JOIN THE COMMUNITY" : "WELCOME BACK"}</p>
          <h1>{isReset ? "Reset your password." : isRegister ? "Make room for more music." : "Good to have you back."}</h1>
          <p>{isReset ? "We'll send you a link to get back into your account." : isRegister ? "Create an account and find your next favorite." : "Sign in to pick up where the music left off."}</p>
        </div>

        {!configured && <div className="notice notice-warning">Firebase Web App settings are not configured yet. Add the VITE_FIREBASE values to your local .env file to enable authentication.</div>}
        {error && <div className="notice notice-error">{error}</div>}
        {message && <div className="notice notice-success">{message}</div>}

        <form className="auth-form" onSubmit={submit}>
          {isRegister && <div className="filter-field"><label htmlFor="name">Your name</label><input id="name" required maxLength="100" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" /></div>}
          <div className="filter-field"><label htmlFor="email">Email address</label><input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" /></div>
          {!isReset && (
            <div className="filter-field password-field">
              <label htmlFor="password">Password</label>
              <div className="password-input">
                <input id="password" type={showPassword ? "text" : "password"} required minLength={6}
                  autoComplete={isRegister ? "new-password" : "current-password"} value={password}
                  onChange={(e) => setPassword(e.target.value)} placeholder="At least 6 characters" />
                <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label="Toggle password visibility">
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>
          )}
          {!isRegister && !isReset && <div className="auth-options"><Link to="/forgot-password">Forgot password?</Link></div>}
          <button className="button button-dark auth-submit" disabled={busy || !configured}>
            {busy ? "Please wait..." : isReset ? "Send reset link" : isRegister ? "Create account" : "Sign in"} <ArrowRight size={17} />
          </button>
        </form>

        {!isReset && (
          <>
            <div className="auth-divider"><span /> OR <span /></div>
            <button className="google-button" disabled={busy || !configured} onClick={google}>
              <span className="google-g">G</span> Continue with Google
            </button>
          </>
        )}

        <p className="auth-switch">
          {isReset ? <>Remembered it? <Link to="/login">Back to sign in</Link></>
            : isRegister ? <>Already have an account? <Link to="/login">Sign in</Link></>
            : <>New to SoundStop? <Link to="/register">Create an account</Link></>}
        </p>
      </section>
    </main>
  );
}
