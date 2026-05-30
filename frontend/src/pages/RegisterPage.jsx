import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '@/services/api';
import Banner from '@/components/ui/Banner';
import '../styles/RegisterPage.css';

const fieldClass =
  'mt-2 w-full rounded border border-gray-300 px-3 py-2 text-sm focus:border-[#D32F2F] focus:outline-none focus:ring-1 focus:ring-[#D32F2F]';

function RegisterPage() {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
  });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const navigate = useNavigate();

  const { name, email, password } = formData;

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    try {
      await api.post('/auth/register', { name, email, password });
      setSuccess('Registration successful! Please log in.');
      setTimeout(() => {
        navigate('/login');
      }, 2000);
    } catch (err) {
      setError(err.response?.data?.msg || 'Registration failed. Please try again.');
      console.error(err);
    }
  };

  return (
    <div className="register-page-wrapper">
      <img
        src="/assets/images/19d16f35-a1b5-4822-b02c-dbb2a131038c.png"
        alt="Byline Logo"
        className="register-background-logo"
      />
      <div className="register-content-wrapper">
        <div className="register-card">
          <h1 className="mb-4 text-center text-xl font-semibold text-gray-900">
            Create Account
          </h1>
          <form onSubmit={handleRegister} className="mt-2">
            <label className="block text-sm font-medium text-gray-700" htmlFor="name">
              Full Name
            </label>
            <input
              id="name"
              name="name"
              type="text"
              required
              className={fieldClass}
              value={name}
              onChange={handleChange}
            />
            <label className="mt-3 block text-sm font-medium text-gray-700" htmlFor="email">
              Email Address
            </label>
            <input
              id="email"
              name="email"
              type="email"
              required
              className={fieldClass}
              value={email}
              onChange={handleChange}
            />
            <label className="mt-3 block text-sm font-medium text-gray-700" htmlFor="password">
              Password
            </label>
            <input
              id="password"
              name="password"
              type="password"
              required
              className={fieldClass}
              value={password}
              onChange={handleChange}
            />

            {error ? (
              <div className="mt-4">
                <Banner severity="error">{error}</Banner>
              </div>
            ) : null}
            {success ? (
              <div className="mt-4">
                <Banner severity="success">{success}</Banner>
              </div>
            ) : null}

            <button
              type="submit"
              className="mt-6 mb-4 w-full rounded bg-[#D32F2F] py-2.5 text-sm font-medium text-white hover:bg-[#B71C1C]"
            >
              Sign Up
            </button>

            <Link to="/login" className="block text-center text-sm text-[#D32F2F] no-underline hover:underline">
              Already have an account? Sign In
            </Link>
          </form>
        </div>
      </div>
    </div>
  );
}

export default RegisterPage;
