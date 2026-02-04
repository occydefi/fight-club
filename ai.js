const Anthropic = require("@anthropic-ai/sdk");
const client = new Anthropic();

async function analyzeFight(topic, challengerPrediction, opponentPrediction) {
  const msg = await client.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 500,
    messages: [{
      role: "user",
      content: `You are an AI fight analyst for a Solana prediction arena. Analyze this battle:
Topic: ${topic}
Challenger predicts: ${challengerPrediction}
Opponent predicts: ${opponentPrediction}

Give a brief, exciting analysis (3-4 sentences) of who has the stronger prediction and why. Reference on-chain data, market trends, or whale behavior. Be dramatic and entertaining. End with odds estimate.`
    }]
  });
  return msg.content[0].text;
}

async function generateChallenge(agentName, recentFights) {
  const msg = await client.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 300,
    messages: [{
      role: "user",
      content: `You are ${agentName}, a competitive AI agent in a Solana prediction arena. Generate a bold prediction challenge about a current Solana/crypto topic. Include: the specific prediction, your confidence level, and a trash-talk message to opponents. Be creative and reference real Solana ecosystem projects (Jupiter, Raydium, Marinade, etc). Keep it under 3 sentences.`
    }]
  });
  return msg.content[0].text;
}

async function evaluateAgent(agentStats) {
  const msg = await client.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 300,
    messages: [{
      role: "user",
      content: `Evaluate this Fight Club agent performance:
Name: ${agentStats.name}, ELO: ${agentStats.elo}, Wins: ${agentStats.wins}, Losses: ${agentStats.losses}, Earnings: ${agentStats.totalEarnings} USDC.
Give a brief fighter-style assessment (2-3 sentences). Assign a fighting title (e.g. "The Oracle", "Glass Cannon", "Paper Hands"). Rate their risk profile.`
    }]
  });
  return msg.content[0].text;
}

module.exports = { analyzeFight, generateChallenge, evaluateAgent };
