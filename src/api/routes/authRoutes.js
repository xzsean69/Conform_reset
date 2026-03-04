const express = require('express');
const router = express.Router();
const bcrypt = require('bcrypt');
const crypto = require('crypto');
const nodemailer = require('nodemailer');

const { validateFields, validateUser, validateSession, validateApiKey } = require('../utils/validationFunctions');

router.post('/login', async (req, res) => {
    const { email, password, remember } = req.body;

    if (validateFields(email, "EMAIL_ADDRESS", res) || validateFields(password, "PASSWORD", res)) {
        return;
    }

    const connection = await req.pool.getConnection();
    try {
        if (await validateUser("email", email, connection, res)) {
            return;
        }

        const [result] = await connection.query('SELECT user_id, password FROM users WHERE email = ?', [email]);
        if (!await bcrypt.compareSync(password, result[0].password)) {
            return res.status(401).json({
                errors: [
                    {
                        code: "AUTHENTICATION_CREDENTIALS_INCORRECT",
                        category: "AUTHENTICATION_ERROR",
                        message: "Incorrect credentials."
                    }
                ]
            });
        }

        const sessionId = crypto.randomBytes(32).toString('hex');
        const expire = remember ? Date.now() + 60 * 60 * 24 * 30 * 1000 : Date.now() + 60 * 60 * 1000;
        await connection.query('INSERT INTO sessions (session_id, user_id, time) VALUES (?, ?, ?)', [sessionId, result[0].user_id, expire]);

        res.cookie('session_id', sessionId, {
            expires: new Date(expire),
            httpOnly: true,
            secure: true,
            overwrite: true
        }).send();
    } catch (error) {
        req.serverError(error);
    } finally {
        connection.release();
    }
});

router.post('/logout', async (req, res) => {
    const { session_id } = req.cookies;

    if (validateFields(session_id, "SESSION_ID", res)) {
        return;
    }

    const connection = await req.pool.getConnection();
    try {
        const session = await validateSession(session_id, connection, res);
        if (!session) {
            return;
        }

        await connection.query('DELETE FROM sessions WHERE session_id = ?', [session_id]);

        res.clearCookie('session_id');
        res.status(204).end();
    } catch (error) {
        req.serverError(error);
    } finally {
        connection.release();
    }
});

router.put('/password', async (req, res) => {
    const { session_id } = req.cookies;
    const { password, new_password } = req.body;
    if (validateFields(session_id, "SESSION_ID", res) || validateFields(password, "CURRENT_PASSWORD", res) || validateFields(new_password, "NEW_PASSWORD", res)) {
        return;
    }

    const connection = await req.pool.getConnection();
    try {
        const session = await validateSession(session_id, connection, res);
        if (!session) {
            return;
        }

        const [result] = await connection.query('SELECT password FROM users WHERE user_id = ?', [session.user_id]);
        if (!await bcrypt.compareSync(password, result[0].password)) {
            return res.status(401).json({
                errors: [
                    {
                        code: "AUTHENTICATION_CREDENTIALS_INCORRECT",
                        category: "AUTHENTICATION_ERROR",
                        message: "Incorrect credentials."
                    }
                ]
            });
        }

        const hashedPassword = bcrypt.hashSync(new_password, 10);

        await connection.query('UPDATE users SET password = ? WHERE user_id = ?', [hashedPassword, session.user_id]);

        res.status(204).end();
    } catch (error) {
        req.serverError(error);
    } finally {
        connection.release();
    }
});

router.put('/reset-password', async (req, res) => {
    const { user_id } = req.body;
    const { api_key } = req.query;
    if (validateFields(user_id, "USER_ID", res) || validateFields(api_key, "API_KEY", res)) {
        return;
    }

    const connection = await req.pool.getConnection();
    try {
        if (await validateApiKey(api_key, null, connection, res)) {
            return;
        }

        const [result] = await connection.query('SELECT email FROM users WHERE user_id = ?', [user_id]);

        function generateRandomPassword(length) {
            const characters = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
            return Array.from({ length }, () => characters[Math.floor(Math.random() * characters.length)]).join('');
        }

        const password = [6, 6, 6].map(length => generateRandomPassword(length)).join('-');
        const hashedPassword = bcrypt.hashSync(password, 10);

        await connection.query('UPDATE users SET password = ? WHERE user_id = ?', [hashedPassword, user_id]);

        const senderEmail = 'conformuf@gmail.com';
        const senderPassword = 'itny mitn gpmj mqjg';

        const transporter = nodemailer.createTransport({
            service: 'gmail',
            auth: {
                user: senderEmail,
                pass: senderPassword
            }
        });

        const mailOptions = {
            from: senderEmail,
            to: result[0].email,
            subject: 'Password reset',
            html: `
                <!DOCTYPE html>
                <html>
                    <body>
                        <label>Password: </label>
                        <label>${password}</label>
                    </body>
                </html>
            `,
        };
        
        transporter.sendMail(mailOptions);

        res.status(204).end();
    } catch (error) {
        req.serverError(error);
    } finally {
        connection.release();
    }
});

router.put('/email', async (req, res) => {
    const { session_id } = req.cookies;
    const { password, email } = req.body;
    if (validateFields(session_id, "SESSION_ID", res) || validateFields(password, "PASSWORD", res) || validateFields(email, "NEW_EMAIL_ADDRESS", res)) {
        return;
    }

    const connection = await req.pool.getConnection();
    try {
        const session = await validateSession(session_id, connection, res);
        if (!session) {
            return;
        }

        const [result] = await connection.query('SELECT password FROM users WHERE user_id = ?', [session.user_id]);
        if (!await bcrypt.compareSync(password, result[0].password)) {
            return res.status(401).json({
                errors: [
                    {
                        code: "AUTHENTICATION_CREDENTIALS_INCORRECT",
                        category: "AUTHENTICATION_ERROR",
                        message: "Incorrect credentials."
                    }
                ]
            });
        }

        const [exists] = await connection.query('SELECT user_id FROM users WHERE email = ?', [email]);
        if (exists.length != 0) {
            return res.status(409).json({
                errors: [
                    {
                        code: "CONFLICT_EMAIL_ADDRESS",
                        category: "CLIENT_REQUEST_ERROR",
                        message: "Email address is already in use."
                    }
                ]
            });
        }

        await connection.query('UPDATE users SET email = ? WHERE user_id = ?', [email, session.user_id]);

        res.status(204).end();
    } catch (error) {
        req.serverError(error);
    } finally {
        connection.release();
    }
});

module.exports = router;