const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());

app.get('/api/anime', async (req, res) => {
    try {
        const response = await fetch("https://api.waifu.pics/sfw/waifu");
        const data = await response.json();
        
        res.json({
            success: true,
            data: {
                image_url: data.url,
                source: "waifu.pics"
            }
        });
    } catch (error) {
        res.status(500).json({ success: false, error: "Gagal mengambil gambar anime" });
    }
});

if (process.env.NODE_ENV !== 'production') {
    const PORT = 3001; 
    app.listen(PORT, '0.0.0.0', () => {
        console.log(`Anime API berjalan di http://localhost:${PORT}`);
    });
}

module.exports = app;
