import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { authService } from '../services/service';
import '../../styles/SignIn.css';

const ForgotPassword = () => {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMessage('');

    try {
      if (!email) {
        setMessage('Please enter your email.');
        return;
      }

      await authService.requestPasswordReset(email);
      setMessage('If the email exists, we sent a reset link. Please check your inbox.');
    } catch (err) {
      setMessage(err?.message || 'Failed to send reset link.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="signin-container">
      <div className="signin-card">
        <div className="signin-header">
          <h1>CCS Research</h1>
          <h2>Forgot password</h2>
          <p>Enter your email to receive a password reset link</p>
        </div>

        <form onSubmit={handleSubmit} className="signin-form">
          {message && <div className="error-message">{message}</div>}

          <div className="form-group">
            <label htmlFor="email">Email address</label>
            <input
              type="email"
              id="email"
              name="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your email"
              required
            />
          </div>

          <button type="submit" className="signin-btn" disabled={loading}>
            {loading ? 'Sending...' : 'Send reset link'}
          </button>
        </form>

        <div className="signin-footer">
          <p>
            Remembered your password?{' '}
            <Link to="/signin" className="register-link">
              Sign in
            </Link>
          </p>
        </div>

        <div className="back-to-home">
          <Link to="/" className="back-link">
            ← Back to Research Repository
          </Link>
        </div>
      </div>
    </div>
  );
};

export default ForgotPassword;

