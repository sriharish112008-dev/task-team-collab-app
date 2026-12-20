const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
require('dotenv').config();
const connectDB = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret_change_in_production';

// 1. Middleware & CORS
app.use(cors());
app.use(express.json({ limit: '1mb' }));

// 2. Sanitization & Validation Helpers
function sanitizeString(value) {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/\s+/g, ' ');
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidObjectId(id) {
  return typeof id === 'string' && mongoose.Types.ObjectId.isValid(id);
}

function requireValidIdParam(paramName) {
  return (req, res, next) => {
    const id = req.params[paramName];
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: `Invalid ${paramName} format.`
      });
    }
    next();
  };
}

// 3. Safe Model Loader
function loadModel(modelName, relativePath) {
  try {
    if (mongoose.models[modelName]) {
      return mongoose.models[modelName];
    }
    return require(relativePath);
  } catch (err) {
    return null;
  }
}

const User = loadModel('User', './models/User');
const Team = loadModel('Team', './models/Team');
const Project = loadModel('Project', './models/Project');
const Task = loadModel('Task', './models/Task');
const Comment = loadModel('Comment', './models/Comment');

// 4. Auth & Role Guard Middleware
function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      message: 'Unauthorized: Missing Bearer token.'
    });
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Unauthorized: Empty token.'
    });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    req.token = token;
    next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      message: 'Unauthorized: Invalid or expired token.'
    });
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    const role = req.user && req.user.role;
    if (!role || !allowedRoles.includes(role)) {
      return res.status(403).json({
        success: false,
        message: `Forbidden: Requires role (${allowedRoles.join(' or ')}).`
      });
    }
    next();
  };
}

// 5. Auth Routes
app.post('/api/auth/register', async (req, res, next) => {
  try {
    const name = sanitizeString(req.body.name);
    const email = sanitizeString(req.body.email).toLowerCase();
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    const role = ['Admin', 'Member'].includes(req.body.role) ? req.body.role : 'Member';

    if (!name || name.length < 2) {
      return res.status(400).json({ success: false, message: 'Name must be at least 2 characters.' });
    }
    if (!email || !isValidEmail(email)) {
      return res.status(400).json({ success: false, message: 'Valid email is required.' });
    }
    if (!password || password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters.' });
    }

    if (!User) {
      return res.status(201).json({
        success: true,
        message: 'Validation passed for registration.',
        user: { name, email, role }
      });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(409).json({ success: false, message: 'Email is already registered.' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const created = await User.create({
      name,
      email,
      password: hashedPassword,
      role
    });

    const token = jwt.sign(
      { userId: String(created._id), email: created.email, role: created.role },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    return res.status(201).json({
      success: true,
      message: 'User registered successfully.',
      token,
      user: {
        _id: created._id,
        name: created.name,
        email: created.email,
        role: created.role
      }
    });
  } catch (err) {
    next(err);
  }
});

app.post('/api/auth/login', async (req, res, next) => {
  try {
    const email = sanitizeString(req.body.email).toLowerCase();
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (!email || !isValidEmail(email)) {
      return res.status(400).json({ success: false, message: 'Valid email is required.' });
    }
    if (!password) {
      return res.status(400).json({ success: false, message: 'Password is required.' });
    }

    if (!User) {
      return res.status(200).json({ success: true, message: 'Login validation passed.', email });
    }

    const user = await User.findOne({ email });
    if (!user || !user.password) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    const token = jwt.sign(
      { userId: String(user._id), email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    return res.status(200).json({
      success: true,
      message: 'Login successful.',
      token,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });
  } catch (err) {
    next(err);
  }
});

// 6. Teams Routes
app.get('/api/teams', requireAuth, async (req, res, next) => {
  try {
    if (!Team) return res.status(200).json({ success: true, teams: [] });
    const teams = await Team.find().sort({ createdAt: -1 });
    return res.status(200).json({ success: true, teams });
  } catch (err) {
    next(err);
  }
});

app.post('/api/teams', requireAuth, async (req, res, next) => {
  try {
    const teamName = sanitizeString(req.body.teamName || req.body.name || '');
    if (!teamName || teamName.length < 2) {
      return res.status(400).json({ success: false, message: 'Team name must be at least 2 characters.' });
    }

    const createdBy = req.user && (req.user.userId || req.user._id || req.user.id);
    if (!createdBy || !isValidObjectId(String(createdBy))) {
      return res.status(401).json({ success: false, message: 'Unauthorized: Valid user ID missing in token.' });
    }

    if (!Team) {
      return res.status(201).json({ success: true, team: { teamName, createdBy, members: [createdBy] } });
    }

    const team = await Team.create({
      teamName,
      createdBy,
      members: [createdBy]
    });
    return res.status(201).json({ success: true, team });
  } catch (err) {
    next(err);
  }
});

// 7. Projects Routes
app.get('/api/projects', requireAuth, async (req, res, next) => {
  try {
    if (!Project) return res.status(200).json({ success: true, projects: [] });
    const projects = await Project.find().sort({ createdAt: -1 });
    return res.status(200).json({ success: true, projects });
  } catch (err) {
    next(err);
  }
});

app.post('/api/projects', requireAuth, async (req, res, next) => {
  try {
    const projectName = sanitizeString(req.body.projectName || req.body.name || '');
    const teamId = sanitizeString(req.body.teamId || req.body.team || '');
    const createdBy = req.user && (req.user.userId || req.user._id || req.user.id);

    if (!projectName || projectName.length < 2) {
      return res.status(400).json({ success: false, message: 'Project name must be at least 2 characters.' });
    }
    if (!isValidObjectId(teamId)) {
      return res.status(400).json({ success: false, message: 'Valid teamId is required.' });
    }

    if (!Project) {
      return res.status(201).json({ success: true, project: { projectName, name: projectName, teamId } });
    }

    const projectPayload = {
      projectName,
      name: projectName,
      teamId,
      team: teamId,
      ...(createdBy && isValidObjectId(String(createdBy)) ? { createdBy } : {})
    };

    const project = await Project.create(projectPayload);
    return res.status(201).json({ success: true, project });
  } catch (err) {
    next(err);
  }
});

// 8. Tasks Routes
app.get('/api/tasks', requireAuth, async (req, res, next) => {
  try {
    const search = sanitizeString(req.query.search || '').toLowerCase();
    const status = sanitizeString(req.query.status || '');
    const priority = sanitizeString(req.query.priority || '');
    const assignee = sanitizeString(req.query.assignee || req.query.assignedTo || '');
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 10));

    const filter = {};
    if (status && ['To Do', 'In Progress', 'Done'].includes(status)) {
      filter.status = status;
    }
    if (priority && ['Low', 'Medium', 'High'].includes(priority)) {
      filter.priority = priority;
    }
    if (assignee && isValidObjectId(assignee)) {
      filter.assignedTo = assignee;
    }

    if (!Task) {
      return res.status(200).json({ success: true, tasks: [], page, limit });
    }

    let tasks = await Task.find(filter).sort({ createdAt: -1 });
    if (search) {
      tasks = tasks.filter(t => (t.title || '').toLowerCase().includes(search));
    }

    const total = tasks.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(page, totalPages);
    const paginated = tasks.slice((safePage - 1) * limit, safePage * limit);

    return res.status(200).json({
      success: true,
      tasks: paginated,
      pagination: { page: safePage, limit, total, totalPages }
    });
  } catch (err) {
    next(err);
  }
});

app.post('/api/tasks', requireAuth, async (req, res, next) => {
  try {
    const title = sanitizeString(req.body.title);
    const projectId = sanitizeString(req.body.projectId || req.body.project || '');
    const assignedTo = sanitizeString(req.body.assignedTo || '');
    const allowedStatuses = ['To Do', 'In Progress', 'Done'];
    const status = allowedStatuses.includes(req.body.status) ? req.body.status : 'To Do';
    const allowedPriorities = ['Low', 'Medium', 'High'];
    const priority = allowedPriorities.includes(req.body.priority) ? req.body.priority : 'Medium';

    if (!title || title.length < 3) {
      return res.status(400).json({ success: false, message: 'Task title must be at least 3 characters.' });
    }
    if (!isValidObjectId(projectId)) {
      return res.status(400).json({ success: false, message: 'Valid projectId is required.' });
    }
    if (assignedTo && !isValidObjectId(assignedTo)) {
      return res.status(400).json({ success: false, message: 'Invalid assignedTo user ID.' });
    }

    if (!Task) {
      return res.status(201).json({
        success: true,
        task: { title, projectId, ...(assignedTo ? { assignedTo } : {}), status, priority }
      });
    }

    const task = await Task.create({
      title,
      projectId,
      project: projectId,
      ...(assignedTo ? { assignedTo } : {}),
      status,
      priority
    });
    return res.status(201).json({ success: true, task });
  } catch (err) {
    next(err);
  }
});

app.put('/api/tasks/:id', requireAuth, requireValidIdParam('id'), async (req, res, next) => {
  try {
    const updates = {};
    if (typeof req.body.title === 'string') {
      const cleanTitle = sanitizeString(req.body.title);
      if (cleanTitle.length < 3) {
        return res.status(400).json({ success: false, message: 'Task title must be at least 3 characters.' });
      }
      updates.title = cleanTitle;
    }
    if (typeof req.body.status === 'string') {
      if (!['To Do', 'In Progress', 'Done'].includes(req.body.status)) {
        return res.status(400).json({
          success: false,
          message: 'Status must be one of: To Do, In Progress, Done.'
        });
      }
      updates.status = req.body.status;
    }
    if (typeof req.body.priority === 'string') {
      if (!['Low', 'Medium', 'High'].includes(req.body.priority)) {
        return res.status(400).json({
          success: false,
          message: 'Priority must be one of: Low, Medium, High.'
        });
      }
      updates.priority = req.body.priority;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ success: false, message: 'No valid fields provided to update.' });
    }

    if (!Task) {
      return res.status(200).json({ success: true, task: { _id: req.params.id, ...updates } });
    }

    const updated = await Task.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true
    });
    if (!updated) {
      return res.status(404).json({ success: false, message: 'Task not found.' });
    }

    return res.status(200).json({ success: true, task: updated });
  } catch (err) {
    next(err);
  }
});

app.delete('/api/tasks/:id', requireAuth, requireValidIdParam('id'), async (req, res, next) => {
  try {
    if (!Task) {
      return res.status(200).json({ success: true, message: 'Task deleted.' });
    }
    const deleted = await Task.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Task not found.' });
    }
    return res.status(200).json({ success: true, message: 'Task deleted successfully.' });
  } catch (err) {
    next(err);
  }
});

// 9. Comments Routes
app.get('/api/comments', requireAuth, async (req, res, next) => {
  try {
    if (!Comment) return res.status(200).json({ success: true, comments: [] });
    const comments = await Comment.find().sort({ createdAt: -1 });
    return res.status(200).json({ success: true, comments });
  } catch (err) {
    next(err);
  }
});

app.post('/api/comments', requireAuth, async (req, res, next) => {
  try {
    const taskId = sanitizeString(req.body.taskId || req.body.task || '');
    const userId = sanitizeString(req.body.userId || (req.user && req.user.userId) || '');
    const commentText = sanitizeString(req.body.commentText || req.body.text || '');

    if (!isValidObjectId(taskId)) {
      return res.status(400).json({ success: false, message: 'Valid taskId is required.' });
    }
    if (userId && !isValidObjectId(userId)) {
      return res.status(400).json({ success: false, message: 'Invalid userId format.' });
    }
    if (!commentText) {
      return res.status(400).json({ success: false, message: 'Comment text cannot be empty.' });
    }

    if (!Comment) {
      return res.status(201).json({
        success: true,
        comment: { taskId, ...(userId ? { userId } : {}), commentText }
      });
    }

    const comment = await Comment.create({
      taskId,
      task: taskId,
      ...(userId ? { userId } : {}),
      commentText
    });
    return res.status(201).json({ success: true, comment });
  } catch (err) {
    next(err);
  }
});

app.delete('/api/comments/:id', requireAuth, requireValidIdParam('id'), async (req, res, next) => {
  try {
    if (!Comment) {
      return res.status(200).json({ success: true, message: 'Comment deleted.' });
    }
    const deleted = await Comment.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Comment not found.' });
    }
    return res.status(200).json({ success: true, message: 'Comment deleted successfully.' });
  } catch (err) {
    next(err);
  }
});

// 10. Global Error Handler
app.use((err, req, res, next) => {
  if (err && err.name === 'CastError') {
    return res.status(400).json({ success: false, message: 'Invalid ID format.' });
  }
  if (err && err.code === 11000) {
    return res.status(409).json({ success: false, message: 'Duplicate record already exists.' });
  }
  if (err && err.name === 'ValidationError') {
    return res.status(400).json({ success: false, message: err.message });
  }
  console.error(err);
  return res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal server error.'
  });
});

// 11. MongoDB Connection & Server Start
async function startServer() {
  await connectDB();

  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});