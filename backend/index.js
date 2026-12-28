
const { PORT } = require('./env');
const stockRoutes = require('./routes/stockRoutes');
const { errorHandler } = require('./middleware/errorHandler');

const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());
app.use('/api', stockRoutes);

// JSON 404 for unmatched routes — keeps API responses consistent (frontend expects JSON).
app.use((req, res) => {
  res.status(404).json({ error: 'Not Found' });
});

app.use(errorHandler);
app.listen(PORT, () => console.log(`Backend running on http://localhost:${PORT}`));

