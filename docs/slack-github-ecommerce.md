# Ecommerce support flow: Slack → AI → GitHub → Slack

## What it does

1. Customer/support message lands in a Slack channel  
2. AI Agent rewrites it into a structured ticket (`title`, `body`, `labels`, `priority`)  
3. A GitHub Issue is created in your ecommerce repo  
4. A confirmation is posted back to the same Slack channel  

## One-time setup

### 1. Credentials (in API)

```bash
# GitHub PAT (classic: repo scope, or fine-grained: Issues write)
curl -X POST http://localhost:3001/credentials \
  -H "Content-Type: application/json" \
  -d '{
    "type": "github_pat",
    "userId": "11111111-1111-4111-8111-111111111111",
    "data": { "token": "ghp_YOUR_TOKEN" }
  }'

# Slack Bot token (xoxb-...)
curl -X POST http://localhost:3001/credentials \
  -H "Content-Type: application/json" \
  -d '{
    "type": "slack_bot",
    "userId": "11111111-1111-4111-8111-111111111111",
    "data": { "token": "xoxb-YOUR_TOKEN" }
  }'
```

### 2. Canvas

1. Open http://localhost:3000/workflow  
2. Click **Load template → Slack → AI → GitHub → Slack**  
3. Edit the GitHub node URL: replace `YOUR_GITHUB_ORG/YOUR_REPO`  
4. On **Create GitHub Issue**, pick the `github_pat` credential  
5. On **Confirm in Slack**, pick the `slack_bot` credential  
6. **Save workflow** — copy the webhook URL shown in the header  

### 3. Slack app

1. [api.slack.com/apps](https://api.slack.com/apps) → Create app  
2. **OAuth & Permissions** → Bot scopes: `chat:write`, `channels:history`, `channels:read`  
3. Install to workspace, copy Bot User OAuth Token → credential above  
4. **Event Subscriptions** → Enable  
   - Request URL: `https://YOUR_PUBLIC_HOST/webhook/<workflowId>`  
     (use [ngrok](https://ngrok.com) or similar while developing: `ngrok http 3001`)  
   - Subscribe to bot events: `message.channels` (and/or `message.groups`)  
5. Invite the bot to the channel: `/invite @YourBot`  

Our webhook already answers Slack’s `url_verification` challenge and ignores bot messages (so confirmations don’t loop).

### 4. Test locally without Slack

```bash
curl -X POST http://localhost:3001/webhook/<workflowId> \
  -H "Content-Type: application/json" \
  -d '{
    "type": "event_callback",
    "team_id": "T123",
    "event": {
      "type": "message",
      "user": "U_CUSTOMER",
      "channel": "C_SUPPORT",
      "text": "Order 4521 arrived damaged, need refund asap"
    }
  }'
```

Then open the execution log from the canvas (or `/executions/<id>`).

## Node map

| Node | Type | Role |
|------|------|------|
| Slack message | `webhook_trigger` | Normalized `text`, `channel`, `user` |
| Refine ticket | `ai_agent` | JSON ticket fields |
| Create GitHub Issue | `http_request` | `POST /repos/.../issues` |
| Confirm in Slack | `http_request` | `chat.postMessage` |
