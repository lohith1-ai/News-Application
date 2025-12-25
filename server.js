require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const axios = require('axios');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const User = require('./models/User');
const SearchHistory = require('./models/SearchHistory');
const Favorite = require('./models/Favorite');
// ✅ Add favorites here
const favoritesRoutes = require('./routes/favorites');
const userRoutes = require('./routes/user');
const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static('public')); // serve frontend files from public/
app.use('/api/favorites', favoritesRoutes);
app.use('/api/auth', userRoutes);
const PORT = process.env.PORT || 5000;
const NEWS_KEY = process.env.NEWS_API_KEY;
const JWT_SECRET = process.env.JWT_SECRET || 'secret';


// Connect to MongoDB
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('✅ MongoDB connected'))
  .catch(err => {
    // This will now log the full error object, including the 'bad auth' message.
    console.error('❌ MongoDB connection error:', err.message);
    console.error(err);
  });


// --- Auth helpers ---
function authMiddleware(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth) return res.status(401).json({ error: 'Missing token' });
  const token = auth.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (e) {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

// --- Auth routes ---
app.post('/api/auth/register', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Missing fields' });
  const exists = await User.findOne({ username });
  if (exists) return res.status(400).json({ error: 'User exists' });
  const passwordHash = await bcrypt.hash(password, 10);
  const user = new User({ username, passwordHash });
  await user.save();
  const token = jwt.sign({ id: user._id, username }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ token, user: { id: user._id, username } });
});

app.post('/api/auth/login', async (req, res) => {
  const { username, password } = req.body;
  const user = await User.findOne({ username });
  if (!user) return res.status(400).json({ error: 'Invalid credentials' });
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) return res.status(400).json({ error: 'Invalid credentials' });
  const token = jwt.sign({ id: user._id, username }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ token, user: { id: user._id, username } });
});

// --- News endpoints (server proxies NewsAPI) ---
// Search articles with filters, page, pageSize
app.get('/api/searchNews', async (req, res) => {
  try {
    // accepted query params: q, from, to, language, sources, page, pageSize
    const params = {
      apiKey: NEWS_KEY,
      q: req.query.q || '',
      from: req.query.from,
      to: req.query.to,
      language: req.query.language,
      sources: req.query.sources,
      page: req.query.page || 1,
      pageSize: req.query.pageSize || 20,
    };
    // ✅ Sources fix (convert to string always)
    if (req.query.sources) {
      const src = String(req.query.sources).trim();
      if (src !== "") params.sources = src;
    }

    // ✅ Language validation
    const validLanguages = ["ar","de","en","es","fr","he","it","nl","no","pt","ru","sv","ud","zh"];
    if (req.query.language && validLanguages.includes(String(req.query.language).trim())) {
      params.language = String(req.query.language).trim();
    }

    // ✅ Dates validation
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (req.query.from && dateRegex.test(req.query.from)) params.from = req.query.from;
    if (req.query.to && dateRegex.test(req.query.to)) params.to = req.query.to;
    if (req.query.sources && req.query.sources.trim() !== "") {
      params.sources = req.query.sources.trim();
    }
     if (req.query.language && req.query.language.trim() !== "") {
      params.language = req.query.language.trim();
    }
    // choose endpoint: everything or top-headlines if category or country or sources not empty?
    const endpoint = req.query.top === 'true'
      ? 'https://newsapi.org/v2/top-headlines'
      : 'https://newsapi.org/v2/everything';

    const r = await axios.get(endpoint, { params });
    res.json(r.data);
  } catch (err) {
    console.error(err?.response?.data || err.message);
    res.status(500).json({ error: 'NewsAPI request failed', details: err?.response?.data || err.message });
  }
});

// top headlines (trending)
app.get('/api/top', async (req, res) => {
  try {
    const params = {
      apiKey: NEWS_KEY,
      country: req.query.country || 'us',
      category: req.query.category,
      pageSize: req.query.pageSize || 10
    };
    Object.keys(params).forEach(k => (params[k] === undefined || params[k] === '') && delete params[k]);
    const r = await axios.get('https://newsapi.org/v2/top-headlines', { params });
    res.json(r.data);
  } catch (err) {
    console.error(err?.response?.data || err.message);
    res.status(500).json({ error: 'Top headlines failed' });
  }
});

// save search history (optionally associate with user)
app.post('/api/history', async (req, res) => {
  try {
    const { query, filters, userId } = req.body;
    const entry = new SearchHistory({ query, filters, user: userId || null });
    await entry.save();
    res.status(201).json(entry);
  } catch (err) {
    res.status(500).json({ error: 'Failed to save history' });
  }
});

// get history (optionally for logged in user)
app.get('/api/history', async (req, res) => {
  try {
    const userId = req.query.userId || null;
    const q = userId ? { user: userId } : {};
    const history = await SearchHistory.find(q).sort({ createdAt: -1 }).limit(parseInt(req.query.limit) || 20);
    res.json(history);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch history' });
  }
});


// clear history (optionally per user)
app.delete('/api/history', async (req, res) => {
  try {
    const userId = req.query.userId || null;
    const q = userId ? { user: userId } : {};
    await SearchHistory.deleteMany(q);
    res.json({ message: 'History cleared' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to clear history' });
  }
});

// Favorites
app.post('/api/favorites', async (req, res) => {
  try {
    const { userId, title, url, description, imageUrl, source } = req.body;
    const fav = new Favorite({ user: userId || null, title, url, description, imageUrl, source });
    await fav.save();
    res.status(201).json(fav);
  } catch (err) {
    res.status(500).json({ error: 'Failed to save favorite' });
  }
});

app.get('/api/favorites', async (req, res) => {
  try {
    const userId = req.query.userId || null;
    const q = userId ? { user: userId } : {};
    const favorites = await Favorite.find(q).sort({ savedAt: -1 });
    res.json(favorites);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch favorites' });
  }
});

app.delete('/api/favorites/:id', async (req, res) => {
  try {
    await Favorite.findByIdAndDelete(req.params.id);
    res.json({ message: 'Deleted' });
  } catch (err) {
    res.status(500).json({ error: 'Fail delete' });
  }
});
// --- News endpoints (server proxies NewsAPI) ---
app.get('/api/searchNews', async (req, res) => {
  try {
    // accepted query params: q, from, to, language, sources, page, pageSize
    const params = {
      apiKey: NEWS_KEY,
      q: req.query.q || '',           // keyword search
      from: req.query.from,
      to: req.query.to,
      language: req.query.language,
      page: req.query.page || 1,
      pageSize: req.query.pageSize || 20,
    };

    // ✅ Only include "sources" if user actually provided it
    if (req.query.sources && req.query.sources.trim() !== "") {
      params.sources = req.query.sources;
    }

    // choose endpoint: top-headlines or everything
    const endpoint = req.query.top === 'true'
      ? 'https://newsapi.org/v2/top-headlines'
      : 'https://newsapi.org/v2/everything';

    // Make request to NewsAPI
    const r = await axios.get(endpoint, { params });
    res.json(r.data);
  } catch (err) {
    console.error(err?.response?.data || err.message);
    res.status(500).json({
      error: 'NewsAPI request failed',
      details: err?.response?.data || err.message
    });
  }
});


// Start server
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
