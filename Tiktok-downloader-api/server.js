const express = require('express');
const cors = require('cors');
const { download } = require('@silent-tech-offc/ttdl');

const app = express();
app.use(cors());

// Endpoint 1: TikTok
app.get('/api/tiktok', async (req, res) => {
    const videoUrl = req.query.url;
    if (!videoUrl) {
        return res.status(400).json({ success: false, error: 'Parameter url wajib diisi' });
    }

    try {
        const data = await download(videoUrl);
        res.json({
            success: true,
            data: {
                title: data.title,
                author: data.author,
                cover: data.cover,
                video_no_watermark: data.videoNoWatermark,
                music: data.music,
                stats: data.stats
            }
        });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Agar bisa dites di Termux (localhost:3000)
if (process.env.NODE_ENV !== 'production') {
    const PORT = 3000;
    app.listen(PORT, '0.0.0.0', () => {
        console.log(`API berjalan di http://localhost:${PORT}`);
    });
}

// WAJIB UNTUK VERCEL:
module.exports = app;
