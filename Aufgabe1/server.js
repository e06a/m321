// server.js
const express = require("express");
const axios = require("axios");

const app = express();
app.use(express.json());

// Konfig aus ENV
const PORT = process.env.PORT || 3000;
const SELF = process.env.SELF || "unknown";
const PEERS = (process.env.PEERS || "")
    .split(",")
    .map(s => s.trim())
    .filter(Boolean);

const selfAddr = `${SELF}:3000`;

let counter = 0;

function simulateLatency() {
    const ms = Math.floor(Math.random() * 300);
    return new Promise(resolve => setTimeout(resolve, ms));
}

function otherPeers() {
    return PEERS.filter(p => p !== selfAddr);
}

async function broadcastIncrement() {
    const peers = otherPeers();
    await Promise.all(peers.map(async (p) => {
        try {
            await axios.post(`http://${p}/replicate`, {} , { timeout: 1000 });
        } catch (e) {
        }
    }));
}

async function reconcileFromPeers() {
    const peers = otherPeers();
    let maxSeen = counter;
    await Promise.all(peers.map(async (p) => {
        try {
            const resp = await axios.get(`http://${p}/counter`, { timeout: 1000 });
            if (typeof resp.data?.counter === "number") {
                maxSeen = Math.max(maxSeen, resp.data.counter);
            }
        } catch (_) {  }
    }));
    if (maxSeen !== counter) {
        counter = maxSeen;
        console.log(`[${SELF}] reconciled -> ${counter}`);
    }
}

app.get("/increment", async (req, res) => {
    await simulateLatency();
    counter += 1;
    console.log(`[${SELF}] /increment -> ${counter}`);
    broadcastIncrement();
    res.json({ counter, node: SELF });
});

app.post("/replicate", async (req, res) => {
    await simulateLatency();
    counter += 1;
    console.log(`[${SELF}] /replicate -> ${counter}`);
    res.json({ counter, node: SELF });
});

app.get("/counter", async (req, res) => {
    await simulateLatency();
    res.json({ counter, node: SELF });
});


app.listen(PORT, async () => {
    console.log(`[${SELF}] running on port ${PORT}; peers=${otherPeers().join(",") || "-"}`);

    await reconcileFromPeers();

    setInterval(reconcileFromPeers, 1000);
});
