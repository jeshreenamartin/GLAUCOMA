from flask import Flask, Response, jsonify, request, session
from flask_cors import CORS
import cv2
import mediapipe as mp
import pyautogui
import threading
import time
from datetime import datetime
import sqlite3
import os
# Remove the incorrect import and add these functions directly in python.py
import sqlite3
import os

# Database functions - add these to your python.py file
def init_db():
    conn = sqlite3.connect('optidrop.db')
    c = conn.cursor()
    
    # Create users table
    c.execute('''CREATE TABLE IF NOT EXISTS users
                 (id INTEGER PRIMARY KEY AUTOINCREMENT,
                  username TEXT UNIQUE NOT NULL,
                  password TEXT NOT NULL,
                  email TEXT,
                  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)''')
    
    # Create applications table
    c.execute('''CREATE TABLE IF NOT EXISTS applications
                 (id INTEGER PRIMARY KEY AUTOINCREMENT,
                  user_id INTEGER,
                  precision_score INTEGER,
                  drop_count INTEGER,
                  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                  FOREIGN KEY (user_id) REFERENCES users (id))''')
    
    # Create feedback table
    c.execute('''CREATE TABLE IF NOT EXISTS feedback
                 (id INTEGER PRIMARY KEY AUTOINCREMENT,
                  user_id INTEGER,
                  message TEXT,
                  rating INTEGER,
                  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                  FOREIGN KEY (user_id) REFERENCES users (id))''')
    
    # Create user_stats table
    c.execute('''CREATE TABLE IF NOT EXISTS user_stats
                 (id INTEGER PRIMARY KEY AUTOINCREMENT,
                  user_id INTEGER UNIQUE,
                  total_applications INTEGER DEFAULT 0,
                  average_precision REAL DEFAULT 0,
                  medication_saved REAL DEFAULT 0,
                  last_application TIMESTAMP,
                  FOREIGN KEY (user_id) REFERENCES users (id))''')
    
    # Insert demo user if not exists
    c.execute('INSERT OR IGNORE INTO users (username, password, email) VALUES (?, ?, ?)', 
              ('demo', 'demo', 'demo@optidrop.com'))
    
    # Insert demo stats if not exists
    c.execute('INSERT OR IGNORE INTO user_stats (user_id, total_applications, average_precision, medication_saved) VALUES (?, ?, ?, ?)',
              (1, 15, 92.5, 27.3))
    
    conn.commit()
    conn.close()

def get_db_connection():
    conn = sqlite3.connect('optidrop.db')
    conn.row_factory = sqlite3.Row
    return conn

def get_user_id_from_session():
    # In a real application, you would get this from the session
    # For simplicity, we'll use a query parameter for demo purposes
    return request.args.get('user_id', type=int)

app = Flask(__name__)
app.secret_key = 'your-secret-key-here'  # Change this in production
CORS(app, supports_credentials=True)  # Enable CORS with credentials

# Initialize MediaPipe FaceMesh
mp_face_mesh = mp.solutions.face_mesh
face_mesh = mp_face_mesh.FaceMesh(refine_landmarks=True)

# Drawing utility
mp_drawing = mp.solutions.drawing_utils
drawing_spec = mp_drawing.DrawingSpec(thickness=1, circle_radius=1, color=(0,255,0))

# Screen size
screen_w, screen_h = pyautogui.size()

# Global variables for alignment data
alignment_data = {
    "status": "Not Aligned ❌",
    "color": "#ff4d4d",
    "drop_count": 0,
    "precision": 0,
    "application_active": False
}

# Lock for thread safety
data_lock = threading.Lock()

# Video capture object
cap = None

def init_camera():
    global cap
    if cap is None or not cap.isOpened():
        cap = cv2.VideoCapture(0)
        if not cap.isOpened():
            print("Error: Could not open camera.")
            return False
    return True

def generate_frames():
    global cap
    if not init_camera():
        return
    
    while True:
        with data_lock:
            if not alignment_data["application_active"]:
                time.sleep(0.1)
                continue
                
        success, frame = cap.read()
        if not success:
            break
            
        h, w, _ = frame.shape
        rgb_frame = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        
        results = face_mesh.process(rgb_frame)

        if results.multi_face_landmarks:
            for face_landmarks in results.multi_face_landmarks:
                # Draw only eyes
                mp_drawing.draw_landmarks(frame, face_landmarks, mp_face_mesh.FACEMESH_LEFT_EYE, landmark_drawing_spec=drawing_spec)
                mp_drawing.draw_landmarks(frame, face_landmarks, mp_face_mesh.FACEMESH_RIGHT_EYE, landmark_drawing_spec=drawing_spec)

                # Get center of left eye (landmark 33)
                left_eye = face_landmarks.landmark[33]
                eye_x, eye_y = int(left_eye.x * w), int(left_eye.y * h)

                # Get mouse position and scale to frame
                mouse_x, mouse_y = pyautogui.position()
                mouse_x = int(mouse_x * (w / screen_w))
                mouse_y = int(mouse_y * (h / screen_h))

                # Draw eye center
                cv2.circle(frame, (eye_x, eye_y), 5, (0, 255, 0), -1)

                # Draw dropper tip (mouse)
                cv2.circle(frame, (mouse_x, mouse_y), 8, (0, 0, 255), -1)

                # Check alignment (distance threshold)
                dist = ((eye_x - mouse_x) ** 2 + (eye_y - mouse_y) ** 2) ** 0.5
                
                with data_lock:
                    if dist < 40:  # threshold pixels
                        alignment_data["status"] = "Dropper Aligned ✅"
                        alignment_data["color"] = "#4CAF50"
                        
                        # Simulate drop application when aligned
                        if alignment_data["drop_count"] < 2 and alignment_data["application_active"]:
                            alignment_data["drop_count"] += 1
                            alignment_data["precision"] = min(100, alignment_data["precision"] + 45)
                    else:
                        alignment_data["status"] = "Not Aligned ❌"
                        alignment_data["color"] = "#ff4d4d"
        
        # Encode the frame
        ret, buffer = cv2.imencode('.jpg', frame)
        frame_bytes = buffer.tobytes()
        
        yield (b'--frame\r\n'
               b'Content-Type: image/jpeg\r\n\r\n' + frame_bytes + b'\r\n')

# API Routes
@app.route('/')
def index():
    return jsonify({"message": "OptiDrop Flask Backend"})

@app.route('/api/video_feed')
def video_feed():
    return Response(generate_frames(), 
                   mimetype='multipart/x-mixed-replace; boundary=frame')

@app.route('/api/alignment-data')
def get_alignment_data():
    with data_lock:
        return jsonify(alignment_data)

@app.route('/api/start-application', methods=['POST'])
def start_application():
    with data_lock:
        alignment_data["application_active"] = True
        alignment_data["drop_count"] = 0
        alignment_data["precision"] = 0
    return jsonify({"status": "started"})

@app.route('/api/stop-application', methods=['POST'])
def stop_application():
    with data_lock:
        alignment_data["application_active"] = False
    return jsonify({"status": "stopped"})

@app.route('/api/reset-drops', methods=['POST'])
def reset_drops():
    with data_lock:
        alignment_data["drop_count"] = 0
        alignment_data["precision"] = 0
    return jsonify({"status": "reset"})

@app.route('/api/register', methods=['POST'])
def register():
    data = request.get_json()
    username = data.get('username')
    password = data.get('password')
    
    if not username or not password:
        return jsonify({"error": "Username and password required"}), 400
    
    conn = get_db_connection()
    try:
        conn.execute('INSERT INTO users (username, password) VALUES (?, ?)', 
                    (username, password))
        conn.commit()
        return jsonify({"message": "User created successfully"}), 201
    except sqlite3.IntegrityError:
        return jsonify({"error": "Username already exists"}), 400
    finally:
        conn.close()

@app.route('/api/login', methods=['POST'])
def login():
    data = request.get_json()
    username = data.get('username')
    password = data.get('password')
    
    if not username or not password:
        return jsonify({"error": "Username and password required"}), 400
    
    conn = get_db_connection()
    user = conn.execute('SELECT * FROM users WHERE username = ? AND password = ?', 
                       (username, password)).fetchone()
    conn.close()
    
    if user:
        # Store user ID in session
        session['user_id'] = user['id']
        return jsonify({
            "message": "Login successful",
            "user": {
                "id": user['id'],
                "username": user['username']
            }
        }), 200
    else:
        return jsonify({"error": "Invalid credentials"}), 401

@app.route('/api/check-auth')
def check_auth():
    user_id = session.get('user_id')
    if user_id:
        conn = get_db_connection()
        user = conn.execute('SELECT * FROM users WHERE id = ?', (user_id,)).fetchone()
        conn.close()
        
        if user:
            return jsonify({
                "loggedIn": True,
                "username": user['username']
            })
    
    return jsonify({"loggedIn": False})

@app.route('/api/logout', methods=['POST'])
def logout():
    session.pop('user_id', None)
    return jsonify({"message": "Logged out successfully"})

@app.route('/api/save-application', methods=['POST'])
def save_application():
    data = request.get_json()
    user_id = session.get('user_id')
    precision = data.get('precision')
    drops = data.get('drops')
    
    if not user_id:
        return jsonify({"error": "User not authenticated"}), 401
    
    conn = get_db_connection()
    conn.execute('INSERT INTO applications (user_id, precision_score, drop_count) VALUES (?, ?, ?)',
                (user_id, precision, drops))
    conn.commit()
    conn.close()
    
    return jsonify({"message": "Application data saved successfully"})

@app.route('/api/feedback', methods=['POST'])
def submit_feedback():
    data = request.get_json()
    user_id = session.get('user_id')
    message = data.get('message')
    rating = data.get('rating')
    
    if not user_id:
        return jsonify({"error": "User not authenticated"}), 401
    
    conn = get_db_connection()
    conn.execute('INSERT INTO feedback (user_id, message, rating) VALUES (?, ?, ?)',
                (user_id, message, rating))
    conn.commit()
    conn.close()
    
    return jsonify({"message": "Feedback submitted successfully"})

@app.route('/api/user-stats')
def get_user_stats():
    user_id = session.get('user_id')
    
    if not user_id:
        return jsonify({"error": "User not authenticated"}), 401
    
    conn = get_db_connection()
    
    # Get total applications
    total_apps = conn.execute('SELECT COUNT(*) FROM applications WHERE user_id = ?', 
                             (user_id,)).fetchone()[0]
    
    # Get average precision
    avg_precision = conn.execute('SELECT AVG(precision_score) FROM applications WHERE user_id = ?', 
                                (user_id,)).fetchone()[0] or 0
    
    # Get medication saved (estimated)
    medication_saved = conn.execute('''
        SELECT SUM(drop_count * 0.3) FROM applications WHERE user_id = ?
    ''', (user_id,)).fetchone()[0] or 0
    
    conn.close()
    
    return jsonify({
        "totalApplications": total_apps,
        "averagePrecision": round(avg_precision, 1),
        "medicationSaved": round(medication_saved, 1),
        "estimatedSavings": round(medication_saved * 0.5, 2)  # $0.50 per drop saved
    })

if __name__ == '__main__':
    # Initialize database
    init_db()
    
    try:
        print("Starting OptiDrop Flask server...")
        app.run(debug=True, threaded=True, port=5000)
    except Exception as e:
        print(f"Error starting server: {e}")
    finally:
        # Release the camera when the app stops
        if cap is not None:
            cap.release()
        print("Server stopped")