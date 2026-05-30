// src/pages/LoginUnified.jsx

import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import api from '@/services/api';
import '@/styles/LoginUnified.css'; // The updated CSS file

import { Mail, Lock, KeyRound, Users } from 'lucide-react';

function LoginUnified() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [stage, setStage] = useState(null); // 'employee' or 'admin'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Handle SSO token from query parameter
  useEffect(() => {
    const ssoToken = searchParams.get('token');
    
    if (ssoToken && !loading) {
      handleSSOLogin(ssoToken);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSSOLogin = async (token) => {
    setLoading(true);
    setError('');
    
    try {
      console.log('🔐 Attempting SSO login with token...');
      const response = await api.post('/auth/sso-login', { token });
      
      if (response.data.success) {
        sessionStorage.setItem('user', JSON.stringify(response.data.user));
        console.log('✅ SSO login successful');
        
        // Remove token from URL
        searchParams.delete('token');
        setSearchParams(searchParams, { replace: true });
        
        navigate('/dashboard');
      }
    } catch (err) {
      console.error('❌ SSO login failed:', err);
      setError(err.response?.data?.msg || 'SSO authentication failed. Please try regular login.');
      setLoading(false);
      
      // Remove token from URL on error
      searchParams.delete('token');
      setSearchParams(searchParams, { replace: true });
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const response = await api.post('/auth/login', { email, password, loginType: stage });
      sessionStorage.setItem('user', JSON.stringify(response.data.user));
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.msg || 'Login failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const renderLoginForm = () => (
    <div className="login-box">
      <div className="login-header">
        <h1 className="login-title">
          {stage === 'admin' ? 'Admin Sign-In' : 'Employee Sign-In'}
        </h1>
        <p className="login-subtitle">Welcome back! Please enter your details.</p>
      </div>

      <form onSubmit={handleLogin} className="login-form">
        {error && <div className="login-error">{error}</div>}

        <div className="login-form-group">
          <input
            id="email" type="email" className="login-input" placeholder="Email Address"
            required value={email} onChange={(e) => setEmail(e.target.value)}
          />
          <Mail className="login-input-icon" size={20} aria-hidden />
        </div>

        <div className="login-form-group">
          <input
            id="password" type="password" className="login-input" placeholder="Password"
            required value={password} onChange={(e) => setPassword(e.target.value)}
          />
          <Lock className="login-input-icon" size={20} aria-hidden />
        </div>

        <button type="submit" className={`login-submit-btn ${loading ? 'is-loading' : ''}`} disabled={loading}>
          {loading ? <div className="login-spinner"></div> : 'Log In'}
        </button>
      </form>
      <div className="back-btn" onClick={() => setStage(null)}>
        &larr; Back to Portal Selection
      </div>
    </div>
  );

  const renderPortalSelection = () => (
    <div className="login-box">
      <div className="login-header">
        <h1 className="login-title">Select Your Portal</h1>
        <p className="login-subtitle">Please choose the appropriate portal to continue.</p>
      </div>
      <div className="login-form">
        <button className="portal-btn primary" onClick={() => setStage('employee')}>
          <Users size={22} aria-hidden />
          <span>Employee Portal</span>
        </button>
        <button className="portal-btn secondary" onClick={() => setStage('admin')}>
          <KeyRound size={22} aria-hidden />
          <span>Admin / Technician Portal</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="login-page-container">
      {/* Left Panel for Illustration */}
      <div className="login-illustration-panel">
        <div className="illustration-content">
          <h2 className="illustration-title">
            {/* UPDATED: Wrapped text in a span for styling */}
            <span className="text-highlight">IT Management Portal</span>
          </h2>
          <p className="illustration-subtitle">
            {/* UPDATED: Wrapped text in a span for styling */}
            <span className="text-highlight">
              Secure, centralized control over your digital infrastructure.
            </span>
          </p>
        </div>
      </div>

      {/* Right Panel for the Form */}
      <div className="login-form-panel">
        {stage ? renderLoginForm() : renderPortalSelection()}
      </div>
    </div>
  );
}

export default LoginUnified;