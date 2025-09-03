import React, { useState, useEffect } from 'react';
import './styles.css';

// Base URL for API calls
const API_BASE_URL = 'http://localhost:5000/api';

function App() {
  const [currentPage, setCurrentPage] = useState('home');
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [user, setUser] = useState(null);
  const [alignmentStatus, setAlignmentStatus] = useState("Not Aligned ❌");
  const [alignmentColor, setAlignmentColor] = useState("#ff4d4d");
  const [dropCount, setDropCount] = useState(0);
  const [applicationActive, setApplicationActive] = useState(false);
  const [applicationComplete, setApplicationComplete] = useState(false);
  const [precisionScore, setPrecisionScore] = useState(0);
  const [userStats, setUserStats] = useState(null);

  // Check if user is logged in on app load
  useEffect(() => {
    checkAuthStatus();
  }, []);

  const checkAuthStatus = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/check-auth`, {
        credentials: 'include'
      });
      const data = await response.json();
      
      if (data.loggedIn) {
        setIsLoggedIn(true);
        setUser({ username: data.username });
        fetchUserStats();
      }
    } catch (error) {
      console.error('Auth check failed:', error);
    }
  };

  const fetchUserStats = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/user-stats`, {
        credentials: 'include'
      });
      if (response.ok) {
        const data = await response.json();
        setUserStats(data);
      }
    } catch (error) {
      console.error('Error fetching user stats:', error);
    }
  };

  // Handle navigation
  const navigateTo = (page) => {
    setCurrentPage(page);
  };

  // Handle login
  const handleLogin = (userData) => {
    setIsLoggedIn(true);
    setUser(userData);
    setCurrentPage('dashboard');
    fetchUserStats();
  };

  // Handle logout
  const handleLogout = async () => {
    try {
      await fetch(`${API_BASE_URL}/logout`, {
        method: 'POST',
        credentials: 'include'
      });
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      setIsLoggedIn(false);
      setUser(null);
      setCurrentPage('home');
      setApplicationActive(false);
      setApplicationComplete(false);
      setDropCount(0);
      setUserStats(null);
    }
  };

  // Start eye drop application
  const startApplication = () => {
    setApplicationActive(true);
    setApplicationComplete(false);
    setDropCount(0);
    setPrecisionScore(0);
    
    // Connect to Python backend when starting application
    fetch(`${API_BASE_URL}/start-application`, {
      method: 'POST',
      credentials: 'include'
    })
    .catch(error => console.error('Error starting application:', error));
  };

  // Complete eye drop application
  const completeApplication = () => {
    setApplicationActive(false);
    setApplicationComplete(true);
    
    // Save application data to database
    if (user) {
      fetch(`${API_BASE_URL}/save-application`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          precision: precisionScore,
          drops: dropCount
        })
      })
      .then(() => fetchUserStats())
      .catch(error => console.error('Error saving application data:', error));
    }
  };

  // Submit feedback
  const submitFeedback = async (message, rating) => {
    try {
      await fetch(`${API_BASE_URL}/feedback`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          message,
          rating
        })
      });
    } catch (error) {
      console.error('Error submitting feedback:', error);
    }
  };

  // Simulate alignment detection from Python backend
  useEffect(() => {
    let interval;
    if (applicationActive) {
      interval = setInterval(() => {
        // Fetch alignment data from Python backend
        fetch(`${API_BASE_URL}/alignment-data`, {
          credentials: 'include'
        })
          .then(response => response.json())
          .then(data => {
            setAlignmentStatus(data.status);
            setAlignmentColor(data.color);
            setDropCount(data.drop_count);
            setPrecisionScore(data.precision);
            
            // Auto-complete when 2 drops are applied
            if (data.drop_count >= 2) {
              completeApplication();
            }
          })
          .catch(error => {
            console.error('Error fetching alignment data:', error);
            // Fallback simulation if backend is not available
            const isAligned = Math.random() > 0.3;
            if (isAligned) {
              setAlignmentStatus("Dropper Aligned ✅");
              setAlignmentColor("#4CAF50");
              if (Math.random() > 0.7 && dropCount < 2) {
                setDropCount(prev => prev + 1);
                setPrecisionScore(prev => Math.min(100, prev + 45));
              }
            } else {
              setAlignmentStatus("Not Aligned ❌");
              setAlignmentColor("#ff4d4d");
            }
            
            if (dropCount >= 2) {
              completeApplication();
            }
          });
      }, 1000);
    }

    return () => clearInterval(interval);
  }, [applicationActive, dropCount]);

  // Initialize Chatbase chatbot
  useEffect(() => {
    // Store the original chatbase function if it exists
    const chatbase = window.chatbase;
    
    // Initialize the chatbase queue if it doesn't exist
    if (!window.chatbase) {
      window.chatbase = function() {
        if (!window.chatbase.q) {
          window.chatbase.q = [];
        }
        window.chatbase.q.push(arguments);
      };
    }
    
    // Load the chatbase script
    const onLoad = function() {
      const script = document.createElement("script");
      script.src = "https://www.chatbase.co/embed.min.js";
      script.id = "AA8RkkRKKgu8fy-mstbCh";
      script.setAttribute("domain", "www.chatbase.co");
      document.body.appendChild(script);
    };
    
    if (document.readyState === "complete") {
      onLoad();
    } else {
      window.addEventListener("load", onLoad);
    }
    
    // Cleanup function
    return () => {
      // Restore original chatbase function if it existed
      if (chatbase) {
        window.chatbase = chatbase;
      }
    };
  }, []);

  // Render the appropriate page based on state
  const renderPage = () => {
    switch(currentPage) {
      case 'home':
        return <HomePage navigateTo={navigateTo} isLoggedIn={isLoggedIn} />;
      case 'login':
        return <LoginPage navigateTo={navigateTo} onLogin={handleLogin} />;
      case 'register':
        return <RegisterPage navigateTo={navigateTo} onLogin={handleLogin} />;
      case 'dashboard':
        return isLoggedIn ? 
          <DashboardPage 
            user={user} 
            onLogout={handleLogout} 
            navigateTo={navigateTo}
            userStats={userStats}
          /> : 
          <LoginPage navigateTo={navigateTo} onLogin={handleLogin} />;
      case 'eye-drop':
        return isLoggedIn ? 
          <EyeDropPage 
            user={user} 
            alignmentStatus={alignmentStatus}
            alignmentColor={alignmentColor}
            dropCount={dropCount}
            applicationActive={applicationActive}
            applicationComplete={applicationComplete}
            precisionScore={precisionScore}
            startApplication={startApplication}
            navigateTo={navigateTo}
            submitFeedback={submitFeedback}
          /> : 
          <LoginPage navigateTo={navigateTo} onLogin={handleLogin} />;
      default:
        return <HomePage navigateTo={navigateTo} isLoggedIn={isLoggedIn} />;
    }
  };

  return (
    <div className="App">
      <Header 
        navigateTo={navigateTo} 
        isLoggedIn={isLoggedIn} 
        onLogout={handleLogout} 
        currentPage={currentPage}
      />
      <main>
        {renderPage()}
      </main>
      {currentPage !== 'dashboard' && currentPage !== 'eye-drop' && <Footer />}
    </div>
  );
}

// Header Component
function Header({ navigateTo, isLoggedIn, onLogout, currentPage }) {
  return (
    <header className="header">
      <div className="container">
        <div className="logo" onClick={() => navigateTo('home')}>
          <i className="fas fa-tint"></i>
          <span className="logo-text">OptiDrop</span>
        </div>
        <nav className="nav">
          <ul>
            <li><a href="#" onClick={() => navigateTo('home')}>Home</a></li>
            <li><a href="#">About</a></li>
            <li><a href="#">Technology</a></li>
            <li><a href="#">Contact</a></li>
            {isLoggedIn && (
              <li><a href="#" onClick={() => navigateTo('eye-drop')}>Eye Drop App</a></li>
            )}
          </ul>
        </nav>
        {isLoggedIn ? (
          <div className="auth-buttons">
            <button className="btn btn-login" onClick={onLogout}>Logout</button>
          </div>
        ) : (
          <div className="auth-buttons">
            <button className="btn btn-login" onClick={() => navigateTo('login')}>Login</button>
            <button className="btn btn-register" onClick={() => navigateTo('register')}>Register</button>
          </div>
        )}
      </div>
    </header>
  );
}

// Home Page Component
function HomePage({ navigateTo, isLoggedIn }) {
  return (
    <div>
      <section className="hero">
        <div className="container">
          <h1>Revolutionizing Glaucoma Treatment with Smart Eye Drop Technology</h1>
          <p>Precision dosing, reduced waste, and improved patient comfort</p>
          {!isLoggedIn && (
            <button className="btn btn-primary" onClick={() => navigateTo('register')}>
              Get Started Today
            </button>
          )}
        </div>
      </section>

      <section className="features">
        <div className="container">
          <div className="feature-card">
            <div className="feature-icon">
              <i className="fas fa-syringe"></i>
            </div>
            <h3>Precision Dosing</h3>
            <p>Our smart applicator delivers exact medication amounts every time</p>
          </div>
          <div className="feature-card">
            <div className="feature-icon">
              <i className="fas fa-piggy-bank"></i>
            </div>
            <h3>Reduce Waste</h3>
            <p>Save up to 30% on medication costs with optimized delivery</p>
          </div>
          <div className="feature-card">
            <div className="feature-icon">
              <i className="fas fa-user-md"></i>
            </div>
            <h3>Better Outcomes</h3>
            <p>Improved adherence leads to more effective treatment</p>
          </div>
        </div>
      </section>

      <section className="problem-section">
        <div className="container">
          <h2>The Problem with Current Eye Drop Applicators</h2>
          <div className="problem-content">
            <div className="problem-text">
              <h3>Challenges in Glaucoma Treatment</h3>
              <ul className="problem-list">
                <li>Medication wastage due to imprecise application</li>
                <li>Inaccurate dosing leading to ineffective treatment</li>
                <li>Patient discomfort and difficulty self-administering</li>
                <li>High overall treatment costs</li>
                <li>Poor adherence to treatment regimens</li>
              </ul>
            </div>
            <div className="problem-image">
              <img src="https://images.unsplash.com/photo-1585435557343-3b092031d5b5?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=600&q=80" alt="Problem illustration" />
            </div>
          </div>
        </div>
      </section>

      <section className="solution-section">
        <div className="container">
          <h2>Our Innovative Solution</h2>
          <p>OptiDrop's smart delivery system uses precision technology to optimize medication efficiency, improve patient adherence, and reduce treatment costs.</p>
          <div className="solution-image">
            <img src="https://images.unsplash.com/photo-1559757148-5c350d0d3c56?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80" alt="OptiDrop solution" />
          </div>
        </div>
      </section>
    </div>
  );
}

// Login Page Component
function LoginPage({ navigateTo, onLogin }) {
  const [formData, setFormData] = useState({
    username: '',
    password: ''
  });
  const [error, setError] = useState('');

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    
    try {
      const response = await fetch(`${API_BASE_URL}/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify(formData)
      });
      
      const data = await response.json();
      
      if (response.ok) {
        onLogin(data.user);
      } else {
        setError(data.error || 'Login failed');
      }
    } catch (error) {
      setError('Network error. Please try again.');
    }
  };

  return (
    <div className="auth-container">
      <div className="container">
        <h2>Login to Your Account</h2>
        {error && <div className="error-message">{error}</div>}
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="username">Username</label>
            <input 
              type="text" 
              id="username" 
              name="username" 
              value={formData.username}
              onChange={handleChange}
              required 
            />
          </div>
          <div className="form-group">
            <label htmlFor="password">Password</label>
            <input 
              type="password" 
              id="password" 
              name="password" 
              value={formData.password}
              onChange={handleChange}
              required 
            />
          </div>
          <button type="submit" className="auth-submit">Login</button>
        </form>
        <div className="auth-link">
          Don't have an account? <a href="#" onClick={() => navigateTo('register')}>Register here</a>
        </div>
        <div className="demo-credentials">
          <p>Demo credentials: username: <strong>demo</strong>, password: <strong>demo</strong></p>
        </div>
      </div>
    </div>
  );
}

// Register Page Component
function RegisterPage({ navigateTo, onLogin }) {
  const [formData, setFormData] = useState({
    username: '',
    password: '',
    confirmPassword: ''
  });
  const [error, setError] = useState('');

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    
    setError('');
    
    try {
      const response = await fetch(`${API_BASE_URL}/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username: formData.username,
          password: formData.password
        })
      });
      
      const data = await response.json();
      
      if (response.ok) {
        // Auto-login after registration
        const loginResponse = await fetch(`${API_BASE_URL}/login`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          credentials: 'include',
          body: JSON.stringify({
            username: formData.username,
            password: formData.password
          })
        });
        
        const loginData = await loginResponse.json();
        
        if (loginResponse.ok) {
          onLogin(loginData.user);
        } else {
          navigateTo('login');
        }
      } else {
        setError(data.error || 'Registration failed');
      }
    } catch (error) {
      setError('Network error. Please try again.');
    }
  };

  return (
    <div className="auth-container">
      <div className="container">
        <h2>Create an Account</h2>
        {error && <div className="error-message">{error}</div>}
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="username">Username</label>
            <input 
              type="text" 
              id="username" 
              name="username" 
              value={formData.username}
              onChange={handleChange}
              required 
            />
          </div>
          <div className="form-group">
            <label htmlFor="password">Password</label>
            <input 
              type="password" 
              id="password" 
              name="password" 
              value={formData.password}
              onChange={handleChange}
              required 
            />
          </div>
          <div className="form-group">
            <label htmlFor="confirmPassword">Confirm Password</label>
            <input 
              type="password" 
              id="confirmPassword" 
              name="confirmPassword" 
              value={formData.confirmPassword}
              onChange={handleChange}
              required 
            />
          </div>
          <button type="submit" className="auth-submit">Register</button>
        </form>
        <div className="auth-link">
          Already have an account? <a href="#" onClick={() => navigateTo('login')}>Login here</a>
        </div>
      </div>
    </div>
  );
}

// Dashboard Page Component
function DashboardPage({ user, onLogout, navigateTo, userStats }) {
  const [activeTab, setActiveTab] = useState('overview');

  return (
    <div className="dashboard">
      <div className="container">
        <div className="dashboard-header">
          <h2>Welcome, {user?.username}!</h2>
          <button className="btn btn-login" onClick={onLogout}>Logout</button>
        </div>

        <div className="dashboard-nav">
          <a href="#" className={activeTab === 'overview' ? 'active' : ''} onClick={() => setActiveTab('overview')}>Overview</a>
          <a href="#" className={activeTab === 'usage' ? 'active' : ''} onClick={() => setActiveTab('usage')}>Usage Analytics</a>
          <a href="#" className={activeTab === 'settings' ? 'active' : ''} onClick={() => setActiveTab('settings')}>Device Settings</a>
          <a href="#" className={activeTab === 'support' ? 'active' : ''} onClick={() => setActiveTab('support')}>Support</a>
        </div>

        <div className="dashboard-content">
          <div className="dashboard-card">
            <h3>Medication Usage</h3>
            <p>Your medication adherence: <strong>92%</strong></p>
            <p>Last application: <strong>Today, 8:30 AM</strong></p>
            <p>Next scheduled: <strong>Tomorrow, 8:30 AM</strong></p>
          </div>
          <div className="dashboard-card">
            <h3>Device Status</h3>
            <p>Battery level: <strong>85%</strong></p>
            <p>Connected: <strong>Yes</strong></p>
            <p>Medication level: <strong>60%</strong></p>
          </div>
          <div className="dashboard-card">
            <h3>Recent Alerts</h3>
            <p>No recent alerts</p>
            <p>Your device is functioning normally</p>
          </div>
          <div className="dashboard-card">
            <h3>Monthly Report</h3>
            <p>Medication saved: <strong>{userStats ? `${userStats.medicationSaved}%` : '22%'}</strong></p>
            <p>Estimated annual savings: <strong>${userStats ? userStats.estimatedSavings : '245'}</strong></p>
          </div>
        </div>

        <div className="application-cta">
          <h3>Ready for your next application?</h3>
          <p>Use our precision-guided system for accurate dosing</p>
          <button className="btn btn-primary" onClick={() => navigateTo('eye-drop')}>
            Start Eye Drop Application
          </button>
        </div>
      </div>
    </div>
  );
}

// Eye Drop Application Page
function EyeDropPage({ user, alignmentStatus, alignmentColor, dropCount, applicationActive, applicationComplete, precisionScore, startApplication, navigateTo, submitFeedback }) {
  const [feedback, setFeedback] = useState('');
  const [rating, setRating] = useState(5);
  const [showFeedback, setShowFeedback] = useState(false);

  const handleFeedbackSubmit = (e) => {
    e.preventDefault();
    submitFeedback(feedback, rating);
    alert('Thank you for your feedback! Your experience helps us improve.');
    setFeedback('');
    setRating(5);
    setShowFeedback(false);
  };

  return (
    <div className="eye-drop-page">
      <div className="container">
        <h2>Smart Eye Drop Application</h2>
        <p>Position your eye in front of the camera and move the dropper to the target</p>
        
        <div className="video-container">
          <div className="video-feed">
            <div className="alignment-status" style={{ color: alignmentColor }}>
              {alignmentStatus}
            </div>
            
            <div className="drop-counter">
              Drops applied: {dropCount}/2
            </div>
            
            {/* Video feed from Python backend */}
            <img src={`${API_BASE_URL}/video_feed`} className="video-stream" alt="Video feed" />
          </div>
        </div>
        
        {applicationComplete && (
          <div className="results-panel">
            <h3>Application Complete!</h3>
            <div className="precision-score">
              <h4>Precision Accuracy</h4>
              <div className="score-circle">
                <span>{precisionScore}%</span>
              </div>
              <p>Your eye drop was applied with {precisionScore}% precision</p>
            </div>
            
            {!showFeedback ? (
              <div className="feedback-prompt">
                <p>How was your experience with this application?</p>
                <button className="btn btn-primary" onClick={() => setShowFeedback(true)}>
                  Provide Feedback
                </button>
                <button className="btn btn-login" onClick={() => navigateTo('dashboard')}>
                  Return to Dashboard
                </button>
              </div>
            ) : (
              <form className="feedback-form" onSubmit={handleFeedbackSubmit}>
                <h4>Share your experience</h4>
                <div className="rating-input">
                  <label>Rating:</label>
                  <select value={rating} onChange={(e) => setRating(parseInt(e.target.value))}>
                    <option value="5">5 Stars</option>
                    <option value="4">4 Stars</option>
                    <option value="3">3 Stars</option>
                    <option value="2">2 Stars</option>
                    <option value="1">1 Star</option>
                  </select>
                </div>
                <textarea 
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  placeholder="How was your experience with the eye drop application? Was it comfortable? Accurate?"
                  rows="4"
                ></textarea>
                <div className="feedback-buttons">
                  <button type="submit" className="btn btn-primary">Submit Feedback</button>
                  <button type="button" className="btn btn-login" onClick={() => setShowFeedback(false)}>
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
        
        {!applicationActive && !applicationComplete && (
          <div className="controls">
            <button className="btn btn-primary" onClick={startApplication}>
              Start Application
            </button>
            <button className="btn btn-login">Calibrate</button>
          </div>
        )}
        
        {applicationActive && (
          <div className="application-in-progress">
            <p>Application in progress... Please keep the dropper steady</p>
            <div className="progress-bar">
              <div 
                className="progress-fill" 
                style={{ width: `${(dropCount / 2) * 100}%` }}
              ></div>
            </div>
          </div>
        )}
        
        <div className="stats">
          <div className="stat">
            <h4>Today's Applications</h4>
            <p>1/2</p>
          </div>
          <div className="stat">
            <h4>Medication Saved</h4>
            <p>27%</p>
          </div>
          <div className="stat">
            <h4>Avg. Precision</h4>
            <p>92%</p>
          </div>
        </div>
      </div>
    </div>
  );
}

// Footer Component
function Footer() {
  return (
    <footer className="footer">
      <div className="container">
        <div className="logo">
          <i className="fas fa-tint"></i>
          <span className="logo-text">OptiDrop</span>
        </div>
        <p>Revolutionizing glaucoma treatment through innovative technology</p>
        
        <div className="footer-links">
          <a href="#">About Us</a>
          <a href="#">Technology</a>
          <a href="#">Privacy Policy</a>
          <a href="#">Terms of Service</a>
          <a href="#">Contact</a>
        </div>
        
        <div className="social-icons">
          <a href="#"><i className="fab fa-facebook"></i></a>
          <a href="#"><i className="fab fa-twitter"></i></a>
          <a href="#"><i className="fab fa-instagram"></i></a>
          <a href="#"><i className="fab fa-linkedin"></i></a>
        </div>
        
        <p>&copy; 2023 OptiDrop. All rights reserved.</p>
      </div>
    </footer>
  );
}

export default App;