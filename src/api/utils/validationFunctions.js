const validateFields = (field, errorMessage, res, canBeEmpty = false, callback = null) => {
    if (field == null || (field == "" && !canBeEmpty)) {
        if (callback) {
            return callback();
        }
        return res.status(400).json({
            errors: [
                {
                    code: `INVALID_${errorMessage}`,
                    category: "CLIENT_REQUEST_ERROR",
                    message: `${errorMessage.charAt(0).toUpperCase() + errorMessage.slice(1)} is a required field.`,
                },
            ],
        });
    }
};

const validateApiKey = async (api_key, user_id, connection, res) => {
    const [apiKey] = await connection.query('SELECT * FROM api_keys WHERE api_key = ? AND (user_id = ? OR user_id IS NULL)', [api_key, user_id]);
    if (apiKey.length == 0) {
        return res.status(403).json({
            errors: [
                {
                    code: "INSUFFICIENT_PRIVILEGES",
                    category: "CLIENT_REQUEST_ERROR",
                    message: "The provided API key does not have sufficient privileges for this operation."
                }
            ]
        });
    }
};

const validateUser = async (column, value, connection, res) => {
    const [userExists] = await connection.query(`SELECT * FROM users WHERE ${column} = ?`, [value]);
    if (userExists.length == 0) {
        return res.status(404).json({
            errors: [
                {
                    code: "RESOURCE_NOT_FOUND",
                    category: "CLIENT_REQUEST_ERROR",
                    message: "User not found."
                }
            ]
        });
    }
};

const validateConnection = async (user_id, connection_id, connection, res) => {
    const [connectionExists] = await connection.query('SELECT * FROM connections WHERE connection_id = ? AND user_id = ?', [connection_id, user_id]);
    if (connectionExists.length == 0) {
        return res.status(404).json({
            errors: [
                {
                    code: "RESOURCE_NOT_FOUND",
                    category: "CLIENT_REQUEST_ERROR",
                    message: "Connection not found."
                }
            ]
        });
    }
};

const validateSession = async (session_id, connection, res, callback = null) => {
    const [result] = await connection.query('SELECT * FROM sessions WHERE session_id = ?', [session_id]);
    if (result.length == 0) {
        if (callback) {
            callback();
        } else {
            res.status(404).json({
                errors: [
                    {
                        code: "RESOURCE_NOT_FOUND",
                        category: "CLIENT_REQUEST_ERROR",
                        message: "Session not found."
                    }
                ]
            });
        }

        return false;
    }

    return result[0];
};

module.exports = {
    validateFields,
    validateApiKey,
    validateUser,
    validateConnection,
    validateSession
}