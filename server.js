const express = require('express');
const cors = require('cors');
const { download } = require('@silent-tech-offc/ttdl');

const app = express();
const PORT = 3000;

app.use(cors());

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

app.listen(PORT, '0.0.0.0', () => {
    console.log(`API berjalan di http://localhost:${PORT}`);
});
