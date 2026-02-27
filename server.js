const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.json());
app.use(express.static('public')); // Serve frontend files

// Initialize wa client to save session locally
const client = new Client({
    authStrategy: new LocalAuth(),
    puppeteer: { headless: true }
});

let isClientReady = false;

// Socket.io for real-time frontend updates
io.on('connection', (socket) => {
    console.log('Frontend connected via socket.');
    if (isClientReady) {
        socket.emit('ready', 'WhatsApp is connected and ready!');
    }
});

// WhatsApp Event: Generate and send QR code to frontend
client.on('qr', async (qr) => {
    console.log('QR Code received, sending to frontend...');
    try {
        const qrCodeDataUrl = await qrcode.toDataURL(qr);
        io.emit('qr', qrCodeDataUrl);
    } catch (err) {
        console.error('Error generating QR code', err);
    }
});

// WhatsApp Event: Client is ready
client.on('ready', () => {
    console.log('WhatsApp Client is ready!');
    isClientReady = true;
    io.emit('ready', 'WhatsApp is connected and ready!');
});

// WhatsApp Event: Authenticated
client.on('authenticated', () => {
    console.log('WhatsApp Authenticated successfully.');
    io.emit('authenticated', 'Authenticated!');
});

// WhatsApp Event: Disconnected
client.on('disconnected', (reason) => {
    console.log('WhatsApp Client disconnected:', reason);
    isClientReady = false;
    io.emit('disconnected', 'WhatsApp disconnected. Please refresh to scan again.');
    client.initialize(); // Reinitialize to get a new QR code
});

client.initialize();

// --- REST API FOR TALLYPRIME INTEGRATION ---

app.post('/api/send-message', async (req, res) => {
    if (!isClientReady) {
        return res.status(503).json({ success: false, error: 'WhatsApp client is not ready. Please scan the QR code.' });
    }

    const { number, message } = req.body;

    if (!number || !message) {
        return res.status(400).json({ success: false, error: 'Phone number and message are required.' });
    }

    try {
        // WhatsApp requires numbers to be formatted with country code and "@c.us"
        // Example: 919876543210 -> 919876543210@c.us
        const formattedNumber = `${number.replace(/\D/g, '')}@c.us`; 
        
        const response = await client.sendMessage(formattedNumber, message);
        res.status(200).json({ success: true, response: response.id.id });
    } catch (error) {
        console.error('Error sending message:', error);
        res.status(500).json({ success: false, error: 'Failed to send message.' });
    }
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});