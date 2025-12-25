const express = require('express');
const router = express.Router();
const Favorite = require('../models/Favorite');

// ➤ Add an article to favorites
router.post('/', async (req, res) => {
  try {
    const { userId, title, url, description, imageUrl, source } = req.body;

    // Prevent duplicates
    const exists = await Favorite.findOne({ url, user: userId || null });
    if (exists) {
      return res.status(400).json({ error: 'Article already in favorites' });
    }

    const fav = new Favorite({
      user: userId || null,
      title,
      url,
      description,
      imageUrl,
      source
    });

    await fav.save();
    res.status(201).json(fav);
  } catch (err) {
    res.status(500).json({ error: 'Failed to save favorite' });
  }
});

// ➤ Get all favorites (optionally by user)
router.get('/', async (req, res) => {
  try {
    const userId = req.query.userId || null;
    const q = userId ? { user: userId } : {};
    const favorites = await Favorite.find(q).sort({ savedAt: -1 });
    res.json(favorites);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch favorites' });
  }
});

// ➤ Delete a favorite by ID
router.delete('/:id', async (req, res) => {
  try {
    await Favorite.findByIdAndDelete(req.params.id);
    res.json({ message: 'Deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete favorite' });
  }
});

module.exports = router;

