const express = require('express');
const router = express.Router();

const fs = require('fs');
const path = require('path');

const bcrypt = require('bcrypt');

const multer = require('multer');
const storage = multer.memoryStorage();
const upload = multer({ storage: storage });

const sharp = require('sharp');

const nodemailer = require('nodemailer');

const { validateFields, validateApiKey, validateUser, validateConnection, validateSession, validateFile } = require('../utils/validationFunctions');

router.post('/', async (req, res) => {
    const { email } = req.body;
    const { api_key } = req.query;

    if (validateFields(email, "EMAIL_ADDRESS", res) || validateFields(api_key, "API_KEY", res)) {
        return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
        return res.status(400).json({
            errors: [
                {
                    code: "INVALID_EMAIL_FORMAT",
                    category: "CLIENT_REQUEST_ERROR",
                    message: "Invalid email format."
                }
            ]
        });
    }

    const connection = await req.pool.getConnection();
    try {
        if (await validateApiKey(api_key, null, connection, res)) {
            return;
        }

        const [userWithEmail] = await connection.query('SELECT * FROM users WHERE email = ?', [email]);
        if (userWithEmail.length != 0) {
            return res.status(409).json({
                errors: [
                    {
                        code: "CONFLICT_EMAIL_ADDRESS",
                        category: "CLIENT_REQUEST_ERROR",
                        message: "User with this email address already exist."
                    }
                ]
            });
        }

        function generateRandomPassword(length) {
            const characters = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
            return Array.from({ length }, () => characters[Math.floor(Math.random() * characters.length)]).join('');
        }

        const password = [6, 6, 6].map(length => generateRandomPassword(length)).join('-');
        const hashedPassword = bcrypt.hashSync(password, 10);

        let userId = Math.floor(Math.random() * (999999999 - 10000000));
        let [userWithId] = await connection.query('SELECT user_id FROM users WHERE user_id = ?', [userId]);
        while (userWithId.length != 0) {
            userId = Math.floor(Math.random() * (999999999 - 10000000));
            userWithId = await connection.query('SELECT user_id FROM users WHERE user_id = ?', [userId]);
        }
        await connection.query('INSERT INTO users (user_id, email, password) VALUES (?, ?, ?)', [userId, email, hashedPassword]);
        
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
            to: email,
            subject: 'Log in credentials',
            html: `
                <!DOCTYPE html>
                <html>
                    <body>
                        <div class="container" style="background-color: #EEEEEE; max-width: 50rem; height: 20rem; padding: 1rem; margin: 2rem; border-radius: 20px; display: flex; flex-direction: column; justify-content: center; align-items: center; font-family: Arial, Helvetica, sans-serif;">
                            <h1>Welcome to Conform UF</h1>
                            <h2>Log in credentials</h2>
                            <p class="obs" style="max-width: 30rem;">The following password shall be changed when first signing in. This can be accomplished by navigating to the Securtiy section of your <a href="https://conformuf.com/dashboard" target="_blank" style="text-decoration: none; color: #A856FF;">dashboard</a>.</p>
                            <div class="credentials" style="display: grid; background-color: #BFBFBF; grid-template-columns: 0.1fr 1fr;">
                                <label>Email:</label>
                                <label>${email}</label>
                                <label>Password:</label>
                                <label>${password}</label>
                            </div>
                            <div class="button" style="display: flex; flex-direction: column; background-color: #A856FF; justify-content: center; align-items: center; width: 80px; border-radius: 5px; margin-top: 2px;">
                                <a href="https://conformuf.com/login" style="text-decoration: none; color: white; margin: 5px; font-weight: 700;">Log in</a>
                            </div>
                            <p>If you require further support, please reply to this email.</p>
                        </div>
                    </body>
                </html>
            `,
        };
        
        transporter.sendMail(mailOptions);

        res.status(201).json({
            user: {
                user_id: userId,
                email: email,
                password: password
            },
            message: "Successfully created a user."
        });
    } catch (error) {
        req.serverError(error);
    } finally {
        connection.release();
    }
});

router.delete('/:user_id', async (req, res) => {
    const { user_id } = req.params;
    const { api_key } = req.query;

    if (validateFields(user_id, "USER_ID", res) || validateFields(api_key, "API_KEY", res)) {
        return;
    }

    const connection = await req.pool.getConnection();
    try {
        if (await validateApiKey(api_key, null, connection, res)) {
            return;
        }
        
        if (await validateUser("user_id", user_id, connection, res)) {
            return;
        }

        await connection.beginTransaction();
        
        await connection.query('DELETE FROM connections WHERE user_id = ?', [user_id]);
        await connection.query('DELETE FROM api_keys WHERE user_id = ?', [user_id]);
        await connection.query('DELETE FROM sessions WHERE user_id = ?', [user_id]);
        await connection.query('DELETE FROM users WHERE user_id = ?', [user_id]);

        await connection.commit();

        res.status(204).json();
    } catch (error) {
        await connection.rollback();
        req.serverError(error);
    } finally {
        connection.release();
    }
});

router.put('/', async (req, res) => {
    validateFields(null, "USER_ID", res);
});

router.put('/:user_id', async (req, res) => {
    const { user_id } = req.params;
    const { session_id } = req.cookies;
    const { name, email, phone, company, title, about, country, city } = req.body;

    if (validateFields(user_id, "USER_ID", res) || validateFields(session_id, "SESSION_ID", res) || validateFields(name, "FULL_NAME", res, true) || validateFields(email, "EMAIL_ADDRESS", res, true) || validateFields(phone, "PHONE_NUMBER", res, true) || validateFields(company, "COMPANY_NAME", res, true) || validateFields(title, "JOB_TITLE", res, true) || validateFields(about, "ABOUT", res, true) || validateFields(country, "COUNTRY_NAME", res, true) || validateFields(city, "CITY_NAME", res, true)) {
        return;
    }

    const connection = await req.pool.getConnection();
    try {
        const session = await validateSession(session_id, connection, res);
        if (!session) {
            return;
        }

        if (await validateUser("user_id", user_id, connection, res)) {
            return;
        }

        await connection.query('UPDATE users SET name = ?, public_email = ?, company_name = ?, company_title = ?, public_phone = ?, about = ?, country = ?, city = ? WHERE user_id = ?', [name, email, company, title, phone, about, country, city, user_id]);

        res.status(204).json();
    } catch (error) {
        req.serverError(error);
    } finally {
        connection.release();
    }
});

router.patch('/:user_id', async (req, res) => {
    const { user_id } = req.params;
    const { session_id } = req.cookies;
    const { name, email, phone, company, title, about, country, city } = req.body;

    if (validateFields(user_id, "USER_ID", res) || validateFields(session_id, "SESSION_ID", res) || (validateFields(name, 'FULL_NAME', res, true) && validateFields(email, 'EMAIL_ADDRESS', res, true) && validateFields(phone, 'PHONE_NUMBER', res, true) && validateFields(company, 'COMPANY_NAME', res, true) && validateFields(title, 'JOB_TITLE', res, true) && validateFields(about, 'ABOUT', res, true) && validateFields(country, 'COUNTRY_NAME', res, true) && validateFields(city, 'CITY_NAME', res, true))) {
        return;
    }

    const connection = await req.pool.getConnection();
    try {
        const session = await validateSession(session_id, connection, res);
        if (!session) {
            return;
        }

        if (await validateUser("user_id", user_id, connection, res)) {
            return;
        }

        let queryString = "";
        const setValues = [];

        if (name || name == "") {
            queryString += 'name = ?, ';
            setValues.push(name);
        }

        if (email || email == "") {
            queryString += 'public_email = ?, ';
            setValues.push(email);
        }

        if (phone | phone == "") {
            queryString += 'public_phone = ?, ';
            setValues.push(phone);
        }

        if (company || company == "") {
            queryString += 'company_name = ?, ';
            setValues.push(company);
        }

        if (title || title == "") {
            queryString += 'company_title = ?, ';
            setValues.push(title);
        }

        if (about || about == "") {
            queryString += 'about = ?, ';
            setValues.push(about);
        }

        if (country || country == "") {
            queryString += 'country = ?, ';
            setValues.push(country);
        }

        if (city || city == "") {
            queryString += 'city = ?, ';
            setValues.push(city);
        }
        queryString = queryString.slice(0, -2);

        await connection.query(`UPDATE users SET ${queryString} WHERE user_id = ?`, [...setValues, user_id]);

        const vCardData = {
            version: '3.0',
            prodid: '-//Apple Inc.//iPhone OS 16.6//EN',
            name: {
            last: name.split(' ')[1] || name,
            first: name.split(' ')[0] || "",
            },
            fn: name,
        };
        
        let vCardString = 'BEGIN:VCARD\n';
        vCardString += `VERSION:${vCardData.version}\n`;
        vCardString += `PRODID:${vCardData.prodid}\n`;
        vCardString += `N:${vCardData.name.last};${vCardData.name.first};;;\n`;
        vCardString += `FN:${vCardData.fn}\n`;
        vCardString += `ORG:${company}\n`;
        vCardString += `TITLE: ${title}\n`;
        vCardString += `EMAIL: ${email}\n`;
        vCardString += `TEL: ${phone}\n`;
        vCardString += `URL: https://conformuf.com/profiles/${user_id}\n`;

        const imagePath = path.join(__dirname, `../../content/images/${user_id}.png`);
        if (fs.existsSync(imagePath)) {
            const imageBuffer = fs.readFileSync(imagePath);
            const base64Image = imageBuffer.toString('base64');
            vCardString += `PHOTO;TYPE=PNG;ENCODING=b;BASE64:${base64Image}\n`;
        }

        vCardString += 'END:VCARD';

        fs.writeFileSync(`src/content/vcards/${user_id}.vcf`, vCardString);

        res.status(204).json();
    } catch (error) {
        req.serverError(error);
    } finally {
        connection.release();
    }
});

router.post('/:user_id/profile-picture', upload.single('profile-picture'), async (req, res) => {
    const { user_id } = req.params;
    const { session_id } = req.cookies;
    const image = req.file;

    if (validateFields(user_id, "USER_ID", res) || validateFields(session_id, "SESSION_ID", res) || validateFields(image, "PROFILE_PICTURE", res)) {
        return;
    }

    const connection = await req.pool.getConnection();
    try {
        const session = await validateSession(session_id, connection, res);
        if (!session) {
            return;
        }

        if (await validateUser("user_id", user_id, connection, res)) {
            return;
        }

        const profilePicturePath = path.join(__dirname, '../../content/images/', `${user_id}.png`);
        const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/jpg']; // Add more allowed types as needed
        if (!allowedMimeTypes.includes(req.file.mimetype)) {
            return res.status(400).json({ message: 'Only JPEG, PNG, and GIF images are allowed.' });
        }
        
        const image = sharp(req.file.buffer);
    
        // Calculate the crop dimensions to make it square
        const { width, height } = await image.metadata();
        const minDimension = Math.min(width, height);
        const xOffset = (width - minDimension) / 2;
        const yOffset = (height - minDimension) / 2;

        await image
            .extract({ left: xOffset, top: Math.round(yOffset), width: minDimension, height: minDimension })
            .resize(512, 512)
            .toFile(profilePicturePath);

        res.status(204).end();
    } catch (error) {
        req.serverError(error);
    } finally {
        connection.release();
    }
});

router.get('/', async (req, res) => {
    validateFields(null, "USER_ID", res);
});

router.get('/:user_id', async (req, res) => {
    const { user_id } = req.params;

    if (validateFields(user_id, "USER_ID", res)) {
        return;
    }

    const connection = await req.pool.getConnection();
    try {
        if (await validateUser("user_id", user_id, connection, res)) {
            return;
        }

        const [result] = await connection.query('SELECT user_id, name, public_email, public_phone, company_name, company_title, about, country, city FROM users WHERE user_id = ?', [user_id]);
        res.status(206).json({
            user: result[0],
            message: "Successfully fetched user."
        });
    } catch (error) {
        req.serverError(error);
    } finally {
        connection.release();
    }
});

router.post('/:user_id/connections', async (req, res) => {
    const { user_id } = req.params;
    const { session_id } = req.cookies;
    const { name, url } = req.body;

    if (validateFields(user_id, "USER_ID", res) || validateFields(name, "WEBSITE_NAME", res) || validateFields(url, "WEBSITE_URL", res) || validateFields(session_id, "SESSION_ID", res)) {
        return;
    }

    const connection = await req.pool.getConnection();
    try {
        const session = await validateSession(session_id, connection, res);
        if (!session) {
            return;
        }

        if (await validateUser("user_id", user_id, connection, res)) {
            return;
        }

        const [result] = await connection.query('INSERT INTO connections (user_id, name, url) VALUES (?, ?, ?)', [user_id, name, url]);

        res.status(201).json({
            connection: {
                connection_id: result.insertId,
                name: name,
                url: url
            },
            message: "Successfully created connection."
        });
    } catch (error) {
        req.serverError(error);
    } finally {
        connection.release();
    }
});

router.delete('/:user_id/connections/:connection_id', async (req, res) => {
    const { user_id, connection_id } = req.params;
    const { session_id } = req.cookies;

    if (validateFields(user_id, "USER_ID", res) || validateFields(connection_id, "CONNECTION_ID", res) || validateFields(session_id, "SESSION_ID", res)) {
        return;
    }

    const connection = await req.pool.getConnection();
    try {
        const session = await validateSession(session_id, connection, res);
        if (!session) {
            return;
        }

        if (await validateUser("user_id", user_id, connection, res) || await validateConnection(user_id, connection_id, connection, res)) {
            return;
        }

        await connection.query('DELETE FROM connections WHERE user_id = ? AND connection_id = ?', [user_id, connection_id]);

        res.status(204).json();
    } catch (error) {
        req.serverError(error);
    } finally {
        connection.release();
    }
});

router.put('/:user_id/connections/:connection_id', async (req, res) => {
    const { user_id, connection_id } = req.params;
    const { session_id } = req.cookies;
    const { name, url } = req.body;

    if (validateFields(user_id, "USER_ID", res) || validateFields(connection_id, "CONNECTION_ID", res) || validateFields(session_id, "SESSION_ID", res) || validateFields(name, "WEBSITE_NAME", res) || validateFields(url, "WEBSITE_URL", res)) {
        return;
    }

    const connection = await req.pool.getConnection();
    try {
        const session = await validateSession(session_id, connection, res);
        if (!session) {
            return;
        }

        if (await validateUser("user_id", user_id, connection, res) || await validateConnection(user_id, connection_id, connection, res)) {
            return;
        }

        await connection.query('UPDATE connections SET name = ?, url = ? WHERE user_id = ? AND connection_id = ?', [name, url, user_id, connection_id]);

        res.status(204).json();
    } catch (error) {
        req.serverError(error);
    } finally {
        connection.release();
    }
});

router.get('/:user_id/connections/:connection_id', async (req, res) => {
    const { user_id, connection_id } = req.params;
    const { logo } = req.query;

    if (validateFields(user_id, "USER_ID", res) || validateFields(connection_id, "CONNECTION_ID", res)) {
        return;
    }

    const connection = await req.pool.getConnection();
    try {
        if (await validateUser("user_id", user_id, connection, res) || await validateConnection(user_id, connection_id, connection, res)) {
            return;
        }

        const [result] = await connection.query('SELECT name, url FROM connections WHERE user_id = ? AND connection_id = ?', [user_id, connection_id]);

        if (logo != undefined) {
            const logoPath = path.join(__dirname, `/public/content/icons/${result[0].name.toLowerCase()}.png`);
            if (fs.existsSync(logoPath)) {
                result[0].logoPath = `/content/icons/${result[0].name.toLowerCase()}.png`;
            } else {
                result[0].logoPath = '/content/icons/web.png';
            }
        }

        res.status(206).json({
            connection: result[0],
            message: "Successfully fetched connection."
        });
    } catch (error) {
        req.serverError(error);
    } finally {
        connection.release();
    }
});

router.get('/:user_id/connections', async (req, res) => {
    const { user_id } = req.params;
    const { logo } = req.query;

    if (validateFields(user_id, "USER_ID", res)) {
        return;
    }

    const connection = await req.pool.getConnection();
    try {
        if (await validateUser("user_id", user_id, connection, res)) {
            return;
        }

        const [result] = await connection.query('SELECT connection_id, name, url FROM connections WHERE user_id = ?', [user_id]);
        
        if (logo != undefined) {
            result.forEach(async connection => {
                const logoPath = path.join(__dirname, `../../content/icons/${connection.name.toLowerCase()}.png`);
                if (fs.existsSync(logoPath)) {
                    connection.logoPath = `/content/icons/${connection.name.toLowerCase()}.png`;
                } else {
                    connection.logoPath = '/content/icons/web.png';
                }
            });
        }

        res.status(206).json({
            connections: result,
            message: "Successfully fetched connections."
        });
    } catch (error) {
        req.serverError(error);
    } finally {
        connection.release();
    }
});

module.exports = router;