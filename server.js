const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3000;

// ---------- middleware ----------
app.use(express.json());

// Serve the static HTML file
app.use(express.static(path.join(__dirname, 'public')));

// ---------- persistence layer ----------
const SAVE_DIR = path.join(__dirname, 'saves');
const SAVE_FILE = path.join(SAVE_DIR, 'players.json');

// Ensure saves directory and file exist
function ensureStorage() {
    if (!fs.existsSync(SAVE_DIR)) fs.mkdirSync(SAVE_DIR, { recursive: true });
    if (!fs.existsSync(SAVE_FILE)) fs.writeFileSync(SAVE_FILE, '{}', 'utf-8');
}

function readAll() {
    ensureStorage();
    return JSON.parse(fs.readFileSync(SAVE_FILE, 'utf-8'));
}

function writeAll(data) {
    ensureStorage();
    fs.writeFileSync(SAVE_FILE, JSON.stringify(data), 'utf-8');
}

// ---------- routes ----------

// Generate a unique player ID
app.get('/api/id', (_req, res) => {
    const pid = 'p_' + crypto.randomBytes(8).toString('hex');
    res.json({ pid });
});

// Save game state
app.put('/api/save/:pid', (req, res) => {
    const { pid } = req.params;
    if (!pid || typeof pid !== 'string' || pid.length > 64) {
        return res.status(400).json({ error: 'Invalid player ID' });
    }

    try {
        const all = readAll();
        all[pid] = {
            state: req.body,
            savedAt: Date.now()
        };
        writeAll(all);
        res.json({ ok: true });
    } catch (err) {
        console.error('Save failed:', err.message);
        res.status(500).json({ error: 'Save failed' });
    }
});

// Load game state
app.get('/api/load/:pid', (req, res) => {
    const { pid } = req.params;
    if (!pid || typeof pid !== 'string' || pid.length > 64) {
        return res.status(400).json({ error: 'Invalid player ID' });
    }

    try {
        const all = readAll();
        const record = all[pid];
        if (!record) {
            return res.status(404).json({ error: 'No save found' });
        }
        res.json({
            state: record.state,
            savedAt: record.savedAt
        });
    } catch (err) {
        console.error('Load failed:', err.message);
        res.status(500).json({ error: 'Load failed' });
    }
});

// Optional: clean up saves older than 90 days (call via cron or manually)
app.delete('/api/cleanup', (_req, res) => {
    try {
        const all = readAll();
        const cutoff = Date.now() - 90 * 24 * 60 * 60 * 1000;
        let removed = 0;
        for (const [pid, record] of Object.entries(all)) {
            if (record.savedAt && record.savedAt < cutoff) {
                delete all[pid];
                removed++;
            }
        }
        writeAll(all);
        res.json({ ok: true, removed });
    } catch (err) {
        res.status(500).json({ error: 'Cleanup failed' });
    }
});

// ---------- start ----------
app.listen(PORT, () => {
    ensureStorage();
    console.log(`OreForge server running on http://localhost:${PORT}`);
});