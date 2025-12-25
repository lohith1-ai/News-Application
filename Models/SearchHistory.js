const mongoose = require('mongoose');

const SearchHistorySchema = new mongoose.Schema({
  query: { type: String, required: true },
  filters: { type: Object },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true }); // this creates createdAt/updatedAt automatically

module.exports = mongoose.model('SearchHistory', SearchHistorySchema);

