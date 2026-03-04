require('dotenv').config();
const express = require('express');
const path = require('path');
const app = express();
const mysql = require('mysql2/promise');
const cookieParser = require('cookie-parser');
const bodyParser = require('body-parser');

const pool = mysql.createPool({
    host: process.env.HOST,
    user: process.env.USER,
    password: process.env.PASSWORD,
    database: process.env.DATABASE,
    connectionLimit: 10
});

app.use(cookieParser());
app.use(bodyParser.json());
app.set('view engine', 'pug');
app.set('views', path.join(__dirname, '..', 'public', 'views'));
app.use(express.static(path.join(__dirname, '..')));

app.use((req, res, next) => {
    req.pool = pool;
    req.serverError = (error) => {
        console.error('Error:', error);
        res.status(500).json({
            errors: [
                {
                    code: "INTERNAL_SERVER_ERROR",
                    category: "SERVER_ERROR",
                    message: "Internal Server Error."
                }
            ]
        });
    };
    next();
});

const usersRoutes = require('./routes/usersRoutes');
const authRoutes = require('./routes/authRoutes');
const webRoutes = require('./routes/webRoutes');

app.use('/api/v1/users', usersRoutes);

app.use('/api/auth', authRoutes);

app.use('/', webRoutes);

const PORT = 3000;
app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});