const express = require('express');
const cors = require('cors');

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '100kb' }));

const origins = new Set(
    (process.env.CLOTHING_ALLOWED_ORIGINS || '')
        .split(',')
        .map(x => x.trim())
        .filter(Boolean)
);

app.use(cors({
    origin: (origin, callback) =>
        callback(null, !origin || origins.has(origin))
}));

async function start() {
    if (process.env.MONGO_URI || process.env.EDUCATION_DB_URI) {
        throw new Error('Clothing service must be isolated');
    }

    const ready = await require('./modules/clothing/index.cjs')(app);

    if (!ready) {
        throw new Error('Clothing module is disabled');
    }

    app.get('/', (req, res) => res.redirect('/clothing/'));

    app.get('/health', (req, res) => {
        res.json({ status: 'ok', service: 'clothing' });
    });

    app.listen(process.env.PORT || 8080, '0.0.0.0', () => {
        console.log('SSR Clothing Service Ready');
    });
}

start().catch(error => {
    console.error('Clothing startup failed:', error.name);
    process.exit(1);
});
