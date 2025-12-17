const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();
app.use(cors());
app.use(express.json());

// logg alle requests for debugging
app.use((req, res, next) => {
    console.log(new Date().toISOString(), req.method, req.url);
    next();
});

// Persist bookings to bookings.json
const BOOKINGS_FILE = path.join(__dirname, 'bookings.json');

let bookings = [];
try {
    if (fs.existsSync(BOOKINGS_FILE)) {
        const raw = fs.readFileSync(BOOKINGS_FILE, 'utf8').trim();
        if (!raw) {
            bookings = [];
        } else {
            const parsed = JSON.parse(raw);
            bookings = Array.isArray(parsed) ? parsed : [parsed];
        }
    } else {
        fs.writeFileSync(BOOKINGS_FILE, '[]', 'utf8');
        bookings = [];
    }
} catch (err) {
    console.error('Feil ved lasting av bookings.json:', err);
    bookings = [];
}

async function saveBookings() {
    try {
        await fs.promises.writeFile(BOOKINGS_FILE, JSON.stringify(bookings, null, 2), 'utf8');
    } catch (err) {
        console.error('Feil ved lagring av bookings.json:', err);
    }
}

// --- API-ruter (post/get) bør ligge før express.static ---
app.post('/api/bookings', async (req, res) => {
    const { navn, rom, dato, tid, tidSlutt, varighet } = req.body;
    if (!navn || !rom || !dato || !tid) {
        return res.status(400).json({ error: 'Manglende felt: navn, rom, dato eller tid' });
    }

    const start = new Date(`${dato}T${tid}`);
    if (isNaN(start)) return res.status(400).json({ error: 'Ugyldig starttid' });

    let end;
    if (tidSlutt) {
        end = new Date(`${dato}T${tidSlutt}`);
        if (isNaN(end)) return res.status(400).json({ error: 'Ugyldig sluttid' });
    } else if (varighet) {
        const minutes = Number(varighet);
        if (isNaN(minutes) || minutes <= 0) return res.status(400).json({ error: 'Ugyldig varighet' });
        end = new Date(start.getTime() + minutes * 60000);
    } else {
        // standard 60 minutter (én time)
        end = new Date(start.getTime() + 60 * 60000);
    }

    if (end <= start) return res.status(400).json({ error: 'Sluttid må være etter starttid' });

    // Sjekk konflikter for samme rom og dato (tillater påfølgende booking, men ikke overlapp)
    const conflicting = bookings.find(b => {
        if (b.rom !== rom || b.dato !== dato) return false;
        const bStart = new Date(`${b.dato}T${b.tid}`);
        const bEnd = new Date(`${b.dato}T${b.tidSlutt}`);
        // overlap hvis start < bEnd && end > bStart
        return start < bEnd && end > bStart;
    });

    if (conflicting) {
        return res.status(409).json({ error: 'Tidspunktet overlapper en eksisterende booking' });
    }

    const booking = {
        id: Date.now().toString(),
        navn,
        rom,
        dato,
        tid,
        // bruk lokal tid i stedet for toISOString (unngå UTC-forskyvning)
        tidSlutt: `${end.getHours().toString().padStart(2,'0')}:${end.getMinutes().toString().padStart(2,'0')}`,
        varighetMin: Math.round((end - start) / 60000)
    };
    bookings.push(booking);

    // lagre til disk
    await saveBookings();

    console.log('Ny booking:', booking);
    res.status(201).json(booking);
});

app.get('/api/bookings', (req, res) => {
    // Ikke cache API-responsen
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    const out = Array.isArray(bookings) ? bookings : (bookings ? [bookings] : []);
    res.json(out);
});

// Serve static files (LoggInn.html og style.css) last
app.use(express.static(__dirname));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Server kjører på http://localhost:${PORT}`);
});