const fs = require('fs');
const path = require('path');

const UPLOAD_DIR = path.resolve(process.cwd(), 'public', 'assets', 'img');
const ALLOWED_MIME_EXTENSIONS = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/gif': 'gif'
};

function parsePositiveId(rawId) {
    const parsed = Number.parseInt(rawId, 10);
    if (!Number.isInteger(parsed) || parsed <= 0 || String(parsed) !== String(rawId).trim()) {
        return null;
    }
    return parsed;
}

function resolveSafeUploadPath(filename) {
    const safeName = path.basename(String(filename || ''));
    const targetPath = path.resolve(UPLOAD_DIR, safeName);
    const prefix = UPLOAD_DIR.endsWith(path.sep) ? UPLOAD_DIR : `${UPLOAD_DIR}${path.sep}`;
    if (!safeName || !targetPath.startsWith(prefix)) {
        return null;
    }
    return targetPath;
}

module.exports = {
    addPlayerPage: (req, res) => {
        res.render('add-player.ejs', { title: "Welcome to Socka | Add a new player", message: '' });
    },

    addPlayer: (req, res) => {
        if (!req.files || !req.files.image) {
            return res.status(400).send("No files were uploaded.");
        }

        const first_name = String(req.body.first_name || '').trim();
        const last_name = String(req.body.last_name || '').trim();
        const position = String(req.body.position || '').trim();
        const number = Number.parseInt(req.body.number, 10);
        const safeUsername = String(req.body.username || '').trim().replace(/[^a-zA-Z0-9_-]/g, '');

        if (!safeUsername || !first_name || !last_name || !position || !Number.isInteger(number)) {
            return res.render('add-player.ejs', {
                message: 'Invalid input. Username may only contain letters, numbers, "-" and "_".',
                title: "Welcome to Socka | Add a new player"
            });
        }

        const uploadedFile = req.files.image;
        const fileExtension = ALLOWED_MIME_EXTENSIONS[uploadedFile.mimetype];
        if (!fileExtension) {
            return res.render('add-player.ejs', {
                message: "Invalid File format. Only 'gif', 'jpeg' and 'png' images are allowed.",
                title: "Welcome to Socka | Add a new player"
            });
        }

        const image_name = `${safeUsername}.${fileExtension}`;
        const uploadPath = resolveSafeUploadPath(image_name);
        if (!uploadPath) {
            return res.status(400).send('Invalid file path.');
        }

        const usernameQuery = 'SELECT id FROM `players` WHERE user_name = ?';
        db.query(usernameQuery, [safeUsername], (err, result) => {
            if (err) {
                console.error('Error checking username:', err);
                return res.status(500).send('Internal server error');
            }
            if (result.length > 0) {
                return res.render('add-player.ejs', {
                    message: 'Username already exists',
                    title: "Welcome to Socka | Add a new player"
                });
            }

            if (!fs.existsSync(UPLOAD_DIR)) {
                fs.mkdirSync(UPLOAD_DIR, { recursive: true });
            }

            uploadedFile.mv(uploadPath, (moveErr) => {
                if (moveErr) {
                    console.error('Error saving uploaded file:', moveErr);
                    return res.status(500).send('Internal server error');
                }
                const insertQuery = 'INSERT INTO `players` (first_name, last_name, position, number, image, user_name) VALUES (?, ?, ?, ?, ?, ?)';
                db.query(insertQuery, [first_name, last_name, position, number, image_name, safeUsername], (insertErr) => {
                    if (insertErr) {
                        console.error('Error inserting player:', insertErr);
                        return res.status(500).send('Internal server error');
                    }
                    return res.redirect('/');
                });
            });
        });
    },

    editPlayerPage: (req, res) => {
        const playerId = parsePositiveId(req.params.id);
        if (!playerId) {
            return res.status(400).send('Invalid player ID');
        }

        const query = 'SELECT * FROM `players` WHERE id = ?';
        db.query(query, [playerId], (err, result) => {
            if (err) {
                console.error('Error fetching player:', err);
                return res.status(500).send('Internal server error');
            }
            if (!result || result.length === 0) {
                return res.status(404).send('Player not found');
            }
            return res.render('edit-player.ejs', { title: "Edit Player", player: result[0], message: '' });
        });
    },

    editPlayer: (req, res) => {
        const playerId = parsePositiveId(req.params.id);
        if (!playerId) {
            return res.status(400).send('Invalid player ID');
        }

        const first_name = String(req.body.first_name || '').trim();
        const last_name = String(req.body.last_name || '').trim();
        const position = String(req.body.position || '').trim();
        const number = Number.parseInt(req.body.number, 10);

        if (!first_name || !last_name || !position || !Number.isInteger(number)) {
            return res.status(400).send('Invalid player data');
        }

        const query = 'UPDATE `players` SET `first_name` = ?, `last_name` = ?, `position` = ?, `number` = ? WHERE `id` = ?';
        db.query(query, [first_name, last_name, position, number, playerId], (err) => {
            if (err) {
                console.error('Error updating player:', err);
                return res.status(500).send('Internal server error');
            }
            return res.redirect('/');
        });
    },

    deletePlayer: (req, res) => {
        const playerId = parsePositiveId(req.params.id);
        if (!playerId) {
            return res.status(400).send('Invalid player ID');
        }

        const getImageQuery = 'SELECT image FROM `players` WHERE id = ?';
        const deleteUserQuery = 'DELETE FROM `players` WHERE id = ?';

        db.query(getImageQuery, [playerId], (err, result) => {
            if (err) {
                console.error('Error fetching player image:', err);
                return res.status(500).send('Internal server error');
            }
            if (!result || result.length === 0) {
                return res.status(404).send("Player not found");
            }

            const deletePath = resolveSafeUploadPath(result[0].image);
            const removeRecord = () => {
                db.query(deleteUserQuery, [playerId], (deleteErr) => {
                    if (deleteErr) {
                        console.error('Error deleting player:', deleteErr);
                        return res.status(500).send('Internal server error');
                    }
                    return res.redirect('/');
                });
            };

            if (!deletePath) {
                return removeRecord();
            }

            fs.unlink(deletePath, (unlinkErr) => {
                if (unlinkErr && unlinkErr.code !== 'ENOENT') {
                    console.error('Error deleting player image:', unlinkErr);
                    return res.status(500).send('Internal server error');
                }
                return removeRecord();
            });
        });
    }
};
