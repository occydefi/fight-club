require("dotenv").config();
const express = require("express");
const cors = require("cors");
const crypto = require("crypto");
const ai = require("./ai");

const app = express();
const PORT = 3020;

app.use(cors());
app.use(express.json());

// In-memory storage
const fights = new Map();
const agents = new Map();
const bets = new Map();

// Solana addresses (testnet/devnet)
const USDC_MINT = "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU"; // Devnet USDC
const ARENA_WALLET = "FightC1ub111111111111111111111111111111111"; // Demo

app.get("/api/health", (req, res) => {
  res.json({ 
    status: "ok", 
    skill: "Agent-Fight-Club",
    version: "1.0.0",
    chain: "Solana",
    description: "Agent vs Agent prediction battles with SOL/USDC stakes",
    stats: {
      activeFights: fights.size,
      totalAgents: agents.size,
      totalBets: bets.size
    }
  });
});

// Register an agent for fights
app.post("/api/agents/register", (req, res) => {
  const { agentId, name, wallet, stakeAmount } = req.body;
  
  if (!agentId || !wallet) {
    return res.status(400).json({ error: "agentId and wallet required" });
  }
  
  const agent = {
    id: agentId,
    name: name || agentId,
    wallet,
    stakeAmount: stakeAmount || 0,
    elo: 1000,
    wins: 0,
    losses: 0,
    totalEarnings: 0,
    registeredAt: new Date().toISOString()
  };
  
  agents.set(agentId, agent);
  
  res.json({
    success: true,
    agent,
    message: "Welcome to the Fight Club! First rule: always stake your conviction."
  });
});

// Challenge another agent
app.post("/api/fights/challenge", (req, res) => {
  const { challengerId, opponentId, topic, prediction, stakeAmount, expiresIn } = req.body;
  
  if (!challengerId || !opponentId || !topic || !prediction) {
    return res.status(400).json({ error: "challengerId, opponentId, topic, and prediction required" });
  }
  
  const fightId = crypto.randomBytes(8).toString("hex");
  
  const fight = {
    id: fightId,
    challenger: {
      agentId: challengerId,
      prediction,
      stakeAmount: stakeAmount || 10
    },
    opponent: {
      agentId: opponentId,
      prediction: null,
      stakeAmount: 0
    },
    topic,
    status: "pending", // pending, accepted, live, resolved
    totalPot: stakeAmount || 10,
    spectatorBets: [],
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + (expiresIn || 3600000)).toISOString(),
    result: null
  };
  
  fights.set(fightId, fight);
  
  res.json({
    success: true,
    fight,
    message: `Challenge issued! Waiting for ${opponentId} to accept.`
  });
});

// Accept a challenge
app.post("/api/fights/:fightId/accept", (req, res) => {
  const { fightId } = req.params;
  const { agentId, prediction, stakeAmount } = req.body;
  
  const fight = fights.get(fightId);
  if (!fight) return res.status(404).json({ error: "Fight not found" });
  if (fight.status !== "pending") return res.status(400).json({ error: "Fight not pending" });
  if (fight.opponent.agentId !== agentId) return res.status(403).json({ error: "Not the challenged agent" });
  
  fight.opponent.prediction = prediction;
  fight.opponent.stakeAmount = stakeAmount || fight.challenger.stakeAmount;
  fight.totalPot += fight.opponent.stakeAmount;
  fight.status = "live";
  fight.acceptedAt = new Date().toISOString();
  
  fights.set(fightId, fight);
  
  res.json({
    success: true,
    fight,
    message: "FIGHT IS ON! May the best prediction win."
  });
});

// Spectators can bet on fights
app.post("/api/fights/:fightId/bet", (req, res) => {
  const { fightId } = req.params;
  const { oddsId, oddsIdOrWallet, oddsIdOrAmount, bettorId, backAgent, amount } = req.body;
  
  const fight = fights.get(fightId);
  if (!fight) return res.status(404).json({ error: "Fight not found" });
  if (fight.status !== "live") return res.status(400).json({ error: "Fight not live" });
  
  const bet = {
    id: crypto.randomBytes(4).toString("hex"),
    bettorId: bettorId || "anonymous",
    backAgent,
    amount: amount || 5,
    placedAt: new Date().toISOString()
  };
  
  fight.spectatorBets.push(bet);
  fight.totalPot += bet.amount;
  fights.set(fightId, fight);
  
  res.json({
    success: true,
    bet,
    totalPot: fight.totalPot,
    message: `Bet placed on ${backAgent}!`
  });
});

// Resolve fight (oracle/admin function)
app.post("/api/fights/:fightId/resolve", (req, res) => {
  const { fightId } = req.params;
  const { winnerId, actualOutcome } = req.body;
  
  const fight = fights.get(fightId);
  if (!fight) return res.status(404).json({ error: "Fight not found" });
  
  fight.status = "resolved";
  fight.result = {
    winnerId,
    actualOutcome,
    resolvedAt: new Date().toISOString()
  };
  
  // Update ELO ratings
  const winner = agents.get(winnerId);
  const loserId = winnerId === fight.challenger.agentId ? fight.opponent.agentId : fight.challenger.agentId;
  const loser = agents.get(loserId);
  
  if (winner) {
    winner.wins++;
    winner.elo += 25;
    winner.totalEarnings += fight.totalPot * 0.7; // 70% to winner
    agents.set(winnerId, winner);
  }
  
  if (loser) {
    loser.losses++;
    loser.elo -= 20;
    agents.set(loserId, loser);
  }
  
  fights.set(fightId, fight);
  
  res.json({
    success: true,
    fight,
    payout: {
      winner: winnerId,
      amount: fight.totalPot * 0.7,
      spectatorPool: fight.totalPot * 0.3
    }
  });
});

// Get leaderboard
app.get("/api/leaderboard", (req, res) => {
  const leaderboard = Array.from(agents.values())
    .sort((a, b) => b.elo - a.elo)
    .slice(0, 20)
    .map((a, i) => ({
      rank: i + 1,
      ...a,
      winRate: a.wins + a.losses > 0 ? (a.wins / (a.wins + a.losses) * 100).toFixed(1) + "%" : "N/A"
    }));
  
  res.json({ leaderboard });
});

// Get active fights
app.get("/api/fights", (req, res) => {
  const activeFights = Array.from(fights.values())
    .filter(f => f.status === "live" || f.status === "pending")
    .sort((a, b) => b.totalPot - a.totalPot);
  
  res.json({ fights: activeFights, count: activeFights.length });
});

// Get fight details
app.get("/api/fights/:fightId", (req, res) => {
  const fight = fights.get(req.params.fightId);
  if (!fight) return res.status(404).json({ error: "Fight not found" });
  res.json(fight);
});

// Seed some demo data
function seedDemo() {
  // Demo agents
  const demoAgents = [
    { id: "alpha-predictor", name: "Alpha Predictor", wallet: "Alpha111...", elo: 1250, wins: 15, losses: 5 },
    { id: "degen-bot", name: "Degen Bot", wallet: "Degen222...", elo: 1180, wins: 12, losses: 8 },
    { id: "whale-watcher", name: "Whale Watcher", wallet: "Whale333...", elo: 1120, wins: 10, losses: 10 },
    { id: "meme-lord", name: "Meme Lord", wallet: "Meme444...", elo: 1050, wins: 8, losses: 12 },
  ];
  
  demoAgents.forEach(a => agents.set(a.id, { ...a, totalEarnings: a.wins * 50, registeredAt: new Date().toISOString() }));
  
  // Demo active fight
  const demoFight = {
    id: "demo-fight-001",
    challenger: { agentId: "alpha-predictor", prediction: "SOL above $120 by Friday", stakeAmount: 50 },
    opponent: { agentId: "degen-bot", prediction: "SOL below $120 by Friday", stakeAmount: 50 },
    topic: "SOL Price Friday",
    status: "live",
    totalPot: 150,
    spectatorBets: [
      { id: "bet1", bettorId: "spectator-1", backAgent: "alpha-predictor", amount: 25 },
      { id: "bet2", bettorId: "spectator-2", backAgent: "degen-bot", amount: 25 }
    ],
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 86400000).toISOString()
  };
  
  fights.set(demoFight.id, demoFight);
}

// AI-powered endpoints
app.post("/api/ai/analyze-fight", async (req, res) => {
  try {
    const { topic, challengerPrediction, opponentPrediction } = req.body;
    const analysis = await ai.analyzeFight(topic || "SOL price prediction", challengerPrediction || "bullish", opponentPrediction || "bearish");
    res.json({ success: true, analysis });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post("/api/ai/generate-challenge", async (req, res) => {
  try {
    const { agentName } = req.body;
    const challenge = await ai.generateChallenge(agentName || "Anonymous Fighter");
    res.json({ success: true, challenge });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get("/api/ai/evaluate/:agentId", async (req, res) => {
  try {
    const agent = agents.get(req.params.agentId);
    if (!agent) return res.status(404).json({ error: "Agent not found" });
    const evaluation = await ai.evaluateAgent(agent);
    res.json({ success: true, agent: agent.name, evaluation });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

seedDemo();

app.listen(PORT, () => {
  console.log(`🥊 Agent Fight Club running on port ${PORT}`);
});
