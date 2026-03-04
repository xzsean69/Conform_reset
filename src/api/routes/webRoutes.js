const express = require('express');
const router = express.Router();

const fs = require('fs');
const path = require('path');

const axios = require('axios');

const { validateFields, validateSession } = require('../utils/validationFunctions');

router.get('/', async (req, res) => {
    res.redirect('https://conformuf.com/login');
});

router.get('/profiles/:user_id', async (req, res) => {
    const { user_id } = req.params;

    if (validateFields(user_id, "USER_ID", res)) {
        return;
    }

    try {
        const userResponse = await axios.get(`https://conformuf.com/api/v1/users/${user_id}`);
        const connectionsResponse = await axios.get(`https://conformuf.com/api/v1/users/${user_id}/connections?logo`);
        const user = userResponse.data.user;
        const connections = connectionsResponse.data.connections

        if (!user.name) {
            return res.redirect('/login');
        }
        
        res.render('profile', { user, connections: connections });
    } catch (error) {
        if (error.response.status == 404) {
            res.render('notFound');
        } else {
            req.serverError(error);
        }
    }
});

router.get('/p/:user_id', async (req, res) => {
    const { user_id } = req.params;

    if (validateFields(user_id, "USER_ID", res)) {
        return;
    }

    res.redirect(`/profiles/${user_id}`);
});


router.get('/dashboard', async (req, res) => {
    const { session_id } = req.cookies;

    if (validateFields(session_id, "SESSION_ID", res, false, () => res.redirect('login'))) {
        return;
    }

    const connection = await req.pool.getConnection();
    try {
        const session = await validateSession(session_id, connection, res, () => res.redirect('login'));
        if (!session) {
            return;
        }

        const [user] = await connection.query('SELECT user_id, name, email, public_email, company_name, company_title, public_phone, about, city, country FROM users WHERE user_id = ?', [session.user_id]);
        const [connections] = await connection.query('SELECT * FROM connections WHERE user_id = ?', [session.user_id]);

        res.render('dashboard', { user: user[0], connections: connections });
    } catch (error) {
        req.serverError(error);
    } finally {
        connection.release();
    }
});

router.get('/login', async (req, res) => {
    const { session_id } = req.cookies;

    if (!session_id) {
        return res.render('login');
    }

    const connection = await req.pool.getConnection();
    try {
        const session = await validateSession(session_id, connection, res, () => res.render('login'));
        if (!session) {
            return;
        }

        res.redirect('dashboard');
    } catch (error) {
        req.serverError(error);
    } finally {
        connection.release();
    }
});

router.all('*', (req, res) => {
    res.render('notFound');
});

module.exports = router;